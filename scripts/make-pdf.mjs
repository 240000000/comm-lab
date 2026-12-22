// 把 docs/ 下的 markdown 渲染成 PDF：pandoc → 单文件 HTML（图内联）→ Edge 无头打印。
// 用法：node scripts/make-pdf.mjs --doc docs/tech-report.md --out D:/harness/work/tmp/pdf/技术报告.pdf
// 图缺失、pandoc 报 warning、页数小于 2 都直接失败，不产出半成品。
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const CSS = [
  "@page { size: A4; margin: 16mm 14mm; }",
  'body { font-family: "Microsoft YaHei", "Segoe UI", sans-serif; font-size: 10.5pt; line-height: 1.57; color: #1a202c; margin: 0; }',
  "h1 { font-size: 20pt; margin: 0 0 6mm; }",
  "h2 { font-size: 14pt; margin: 7mm 0 3mm; page-break-after: avoid; border-bottom: 1px solid #e2e8f0; padding-bottom: 1.5mm; }",
  "h3 { font-size: 11.5pt; margin: 5mm 0 2mm; page-break-after: avoid; }",
  "p, ul, ol { orphans: 3; widows: 3; }",
  "table { border-collapse: collapse; width: 100%; font-size: 8.8pt; margin: 2mm 0; page-break-inside: auto; }",
  "th, td { border: 1px solid #cbd5e0; padding: 0.8mm 1.8mm; text-align: left; vertical-align: top; }",
  "th { background: #f7fafc; }",
  "code { font-family: Consolas, monospace; font-size: 9pt; background: #f7fafc; }",
  "pre { background: #f7fafc; padding: 2mm 3mm; font-size: 8.6pt; white-space: pre-wrap; page-break-inside: avoid; }",
  "img { max-width: 100%; height: auto; display: block; margin: 2mm auto; page-break-inside: avoid; }",
  "figure { margin: 3mm 0; page-break-inside: avoid; }",
  "figcaption, .caption { font-size: 8.8pt; color: #4a5568; text-align: center; }",
  "blockquote { margin: 2mm 0; padding-left: 3mm; border-left: 2px solid #cbd5e0; color: #4a5568; }",
  ".pdf-stamp { font-size: 9pt; color: #4a5568; margin: 0 0 4mm; }",
  ".pdf-toc { margin: 4mm 0 6mm; page-break-inside: avoid; }",
  ".pdf-toc-title { font-size: 11pt; font-weight: 600; margin: 0 0 2mm; }",
  ".pdf-toc ul { list-style: none; margin: 0; padding: 0; }",
  ".pdf-toc li { display: flex; justify-content: space-between; gap: 6mm; font-size: 10pt; border-bottom: 1px dotted #cbd5e0; padding: 1.4mm 0; }",
].join("\n");

export function tocHtml(entries, pages) {
  const rows = entries
    .map((text, index) => {
      const label = text.length > 1 ? text[0] + "\u200b" + text.slice(1) : text;
      return "<li><span>" + label + "</span><span>" + (pages[index] || "") + "</span></li>";
    })
    .join("");
  return '<div class="pdf-toc"><div class="pdf-toc-title">目　录</div><ul>' + rows + "</ul></div>";
}

function headingPages(file, entries, skipPages = 0) {
  const script = [
    "import sys, json",
    "try:",
    "    import pymupdf as fitz",
    "except ImportError:",
    "    import fitz",
    "doc = fitz.open(sys.argv[1])",
    "entries = json.loads(sys.argv[2])",
    "skip_pages = int(sys.argv[3])",
    "texts = [''.join(page.get_text().split()) for page in doc]",
    "pages = []",
    "start = 0",
    "for entry in entries:",
    "    key = ''.join(entry.split())",
    "    hit = -1",
    "    for index in range(start, len(texts)):",
    "        if index < skip_pages:",
    "            continue",
    "        if key and key in texts[index]:",
    "            hit = index",
    "            break",
    "    pages.append(hit + 1)",
    "    if hit >= 0:",
    "        start = hit",
    "print(json.dumps(pages))",
  ].join("\n");
  const raw = execFileSync("python", ["-c", script, file, JSON.stringify(entries), String(skipPages)], { encoding: "utf8" });
  return JSON.parse(raw.trim());
}

function parseArgs(argv) {
  const opts = { doc: "", out: "", tag: "", keep: false, toc: false };
  for (let i = 0; i < argv.length; i += 1) {
    const one = argv[i];
    if (one === "--doc") { opts.doc = argv[i + 1]; i += 1; }
    else if (one === "--out") { opts.out = argv[i + 1]; i += 1; }
    else if (one === "--tag") { opts.tag = argv[i + 1]; i += 1; }
    else if (one === "--keep") opts.keep = true;
    else if (one === "--toc") opts.toc = true;
    else if (one.startsWith("--")) throw new Error("不认识的参数：" + one);
  }
  return opts;
}

function imageRefs(markdown) {
  const found = [];
  const pattern = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let hit = pattern.exec(markdown);
  while (hit !== null) { found.push(hit[1]); hit = pattern.exec(markdown); }
  return found;
}

export function missingImages(markdown, baseDir) {
  return imageRefs(markdown).filter((one) => /^https?:/i.test(one) === false && !existsSync(join(baseDir, one)));
}

function pdfPages(file) {
  const code = "from pypdf import PdfReader; import sys; print(len(PdfReader(sys.argv[1]).pages))";
  return Number(execFileSync("python", ["-c", code, file], { encoding: "utf8" }).trim());
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.doc || !opts.out) {
    console.error("用法：node scripts/make-pdf.mjs --doc docs/tech-report.md --out <绝对路径>.pdf [--keep]");
    process.exit(2);
  }
  const docPath = isAbsolute(opts.doc) ? opts.doc : join(ROOT, opts.doc);
  if (!existsSync(docPath)) throw new Error("找不到 markdown：" + docPath);
  const outPath = isAbsolute(opts.out) ? opts.out : join(ROOT, opts.out);
  const baseDir = dirname(docPath);
  const markdown = readFileSync(docPath, "utf8");
  const missing = missingImages(markdown, baseDir);
  if (missing.length > 0) throw new Error("这些图在 markdown 里引用了但磁盘上没有：" + missing.join("、"));
  const titleHit = /^#\s+(.+)$/m.exec(markdown);
  const title = titleHit ? titleHit[1].trim() : docPath;
  if (!existsSync(EDGE)) throw new Error("找不到 Edge：" + EDGE);

  const work = mkdtempSync(join(tmpdir(), "make-pdf-"));
  const htmlPath = join(work, "doc.html");
  const args = [docPath, "-f", "gfm+implicit_figures", "-t", "html5", "--standalone", "--embed-resources",
    "--resource-path=" + baseDir, "--metadata", "pagetitle=" + title, "-o", htmlPath];
  execFileSync("pandoc", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const html = readFileSync(htmlPath, "utf8");
  const imgTags = (html.match(/<img/g) || []).length;
  const embedded = (html.match(/data:image/g) || []).length;
  if (imgTags !== embedded) throw new Error("有图没内联进 HTML：" + imgTags + " 个 <img>，只有 " + embedded + " 个 data:image");
  const tag = opts.tag || execFileSync("git", ["describe", "--tags", "--abbrev=0"], { cwd: ROOT, encoding: "utf8" }).trim();
  const sha = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  const stamp = '<p class="pdf-stamp">对应提交 ' + sha + '（tag ' + tag + '）· ' + new Date().toISOString().slice(0, 10) + " · https://240000000.github.io/comm-lab/" + "</p>";
  // 论文版式：宋体正文、黑体标题、首行缩进 2 字符、三线表，覆盖上面的网页版样式。
  const PAPER_CSS = [
    "body { font-family: 'SimSun', 'Songti SC', 'Noto Serif CJK SC', serif; background: #fff; color: #000; font-size: 12pt; line-height: 1.8; text-align: justify; }",
    "h1 { font-family: 'SimHei', 'Heiti SC', 'Noto Sans CJK SC', sans-serif; font-size: 18pt; font-weight: bold; text-align: center; margin: 4mm 0 6mm; }",
    "h2 { font-family: 'SimHei', 'Heiti SC', 'Noto Sans CJK SC', sans-serif; font-size: 14pt; border-bottom: none; padding-bottom: 0; margin: 7mm 0 3mm; }",
    "h3 { font-family: 'SimHei', 'Heiti SC', 'Noto Sans CJK SC', sans-serif; font-size: 12pt; margin: 4.5mm 0 2mm; }",
    "p { text-indent: 2em; margin: 0 0 1.2mm; }",
    "h1 + p { text-align: center; text-indent: 0; margin: 0 0 5mm; }",
    "li { text-indent: 0; }",
    "table { display: table; font-size: 9.5pt; line-height: 1.5; margin: 1.5mm auto 4mm; width: auto; max-width: 100%; border-collapse: collapse; page-break-inside: avoid; overflow-x: visible; }",
    "th, td { border: none; border-bottom: 0.5pt solid #000; padding: 1mm 1.6mm; text-indent: 0; vertical-align: middle; text-align: center; }",
    "thead th { border-top: 1.2pt solid #000; border-bottom: 0.75pt solid #000; background: none; font-family: 'SimHei', 'Heiti SC', sans-serif; font-weight: normal; }",
    "tbody tr:last-child td { border-bottom: 1.2pt solid #000; }",
    "p.caption, .caption { font-family: 'SimHei', 'Heiti SC', sans-serif; font-size: 10.5pt; color: #000; text-align: center; text-indent: 0; margin: 4mm 0 1.5mm; page-break-after: avoid; white-space: pre-wrap; }",
    "figcaption { font-family: 'SimSun', serif; font-size: 10pt; color: #000; text-align: center; text-indent: 0; margin-top: 1.5mm; }",
    "img { max-width: 88%; margin: 2mm auto 1mm; }",
    "blockquote { color: #222; border-left: 2px solid #888; text-indent: 0; font-size: 10.5pt; }",
    "code { font-size: 9pt; background: #f4f4f4; }",
    "pre { font-size: 8.6pt; line-height: 1.45; background: #f7f7f7; }",
    ".pdf-stamp { font-size: 8.5pt; color: #555; text-align: right; text-indent: 0; margin: 0 0 4mm; }",
    ".pdf-toc { margin: 2mm 0 8mm; }",
    ".pdf-toc-title { font-family: 'SimHei', sans-serif; font-size: 14pt; text-align: center; letter-spacing: 0.5em; margin: 0 0 3mm; }",
    ".pdf-toc li { font-family: 'SimSun', serif; font-size: 11pt; border-bottom: none; padding: 0.9mm 0; text-indent: 0; }",
  ].join("\n");
  const styled = html.replace(/<p>表(\d+) ([^<]*)/g, '<p class="caption">表$1&nbsp;&nbsp;$2').replace("</head>", "<style>" + CSS + "\n" + PAPER_CSS + "</style></head>");
  const withStamp = styled.replace(/(<body[^>]*>)/, "$1" + stamp);
  const compose = (toc) => (toc ? withStamp.replace(/(<h2\b)/, toc + "$1") : withStamp);
  const printTo = (pageHtml, target) => {
    writeFileSync(htmlPath, pageHtml);
    execFileSync(EDGE, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer",
      "--user-data-dir=" + join(work, "edge"), "--print-to-pdf=" + target, "file:///" + htmlPath.split("\\").join("/")],
      { stdio: "ignore" });
    if (!existsSync(target)) throw new Error("Edge 没写出 PDF：" + target);
  };

  const tocEntries = opts.toc
    ? [...readFileSync(docPath, "utf8").matchAll(/^##\s+(.+)$/gm)].map((match) => match[1].trim())
    : [];
  if (tocEntries.length > 0) {
    const probePath = join(work, "toc-probe.pdf");
    printTo(compose(""), probePath);
    let pages = headingPages(probePath, tocEntries);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      printTo(compose(tocHtml(tocEntries, pages)), probePath);
      const measured = headingPages(probePath, tocEntries);
      if (measured.includes(0)) break;
      const stable = measured.join() === pages.join();
      pages = measured;
      if (stable) break;
    }
    printTo(compose(tocHtml(tocEntries, pages)), outPath);
    console.log(" 目录：" + tocEntries.length + " 条，页码 " + pages.join(" / "));
  } else {
    printTo(compose(""), outPath);
  }
  // 页码：Edge 关掉了页眉页脚，这里用 PyMuPDF 在每页底部居中补「n / N」。
  const py = [
    "import sys",
    "try:",
    "    import pymupdf as fitz",
    "except ImportError:",
    "    import fitz",
    "doc = fitz.open(sys.argv[1])",
    "n = doc.page_count",
    "for page in doc:",
    "    r = page.rect",
    "    t = f'第 {page.number + 1} 页'",
    "    w = sum(9 if ord(c) > 127 else 4.5 for c in t)",
    "    page.insert_text((r.width / 2 - w / 2, r.height - 16), t, fontsize=9, fontname='china-s', color=(0.2, 0.2, 0.2))",
    "doc.saveIncr()",
    "doc.close()",
  ].join("\n");
  execFileSync("python", ["-c", py, outPath], { stdio: "inherit" });
  const pages = pdfPages(outPath);
  if (pages < 2) throw new Error("PDF 只有 " + pages + " 页，多半是渲染失败：" + outPath);
  const bytes = statSync(outPath).size;
  console.log("已出 PDF：" + outPath);
  console.log("  " + title + " · " + pages + " 页 · " + bytes + " 字节 · " + imgTags + " 张图内联");
  if (opts.keep) console.log("  HTML 留在：" + htmlPath);
}

main();
