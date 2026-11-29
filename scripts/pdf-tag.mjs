// 两份 PDF 的页首都写着版本锚点：「对应提交 2bdb7bf（tag R149）」「本文件对应仓库 tag `R140`」。
// 打包的含义是「这版源码配这两份文档」，锚点和 tag 对不上，就是拿旧文档配新代码。
// 这里只做纯文本判定；读 PDF 的活留给调用方（pack.mjs 用 pypdf 取第 1 页文本）。

const MARK = /tag\s*`?(R\d+[a-z]?)/i;

export function pdfTagOf(text) {
  const hit = MARK.exec(text ?? "");
  return hit ? hit[1].replace(/^r/i, "R") : null;
}

// 返回问题清单：空数组代表两份 PDF 都标着这次的 tag。
export function judgePdfTags({ report, intro }, tag) {
  const problems = [];
  for (const [name, got] of [["技术报告", report], ["作品介绍", intro]]) {
    if (!got) problems.push(`${name}的页首没有 tag 标记，说不清它配的是哪一版`);
    else if (got !== tag) problems.push(`${name}对应 ${got}，这次按 ${tag} 打包`);
  }
  return problems;
}
