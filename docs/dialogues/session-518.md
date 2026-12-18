# session-518：R673 无障碍静态走查

用户：继续优化项目。

## 本轮做了什么

- 背景：提交清单里「窄屏/键盘无障碍还没逐页走查」一直是低优先级欠账；`docs/content-pipeline.md` 也写着下一步含无障碍。浏览器类的走查脚本（spot-mobile / smoke-pages）需要真开浏览器，本环境跑不了，所以先做**不开浏览器的静态层**。
- 静态扫描结果：`src/**/*.tsx` 共 125 个 `<button>` 全部带 `type`；没有 `<img>` 缺 alt；没有 `<a>` 缺 href（ResultExport 里的 `<a download>` 是注释里的示例，去掉注释后无命中）；唯一缺口是 `PdfPane.tsx` 的教材原页 `<canvas>` 既没 aria-hidden 也没 aria-label。
- `src/labs/PdfPane.tsx`：给教材原页 canvas 加 `role="img"` 与 `aria-label={`教材第 ${page} 页原页`}`。
- `src/index.css`：加全局焦点环 `:where(button, a, input, select, textarea, summary, [tabindex]):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`——已有 12 处具体 :focus-visible 样式，补上兜底的一条。
- 新增 `tests/a11y-static.test.ts`：先剥注释再扫 src 下全部 tsx，断言四条硬约定（canvas 有 aria-hidden 或 aria-label；img 有 alt；button 有 type；a 有 href），另加两条下界断言（canvas≥10、button≥80）防止扫描器自己失效，以及 PdfPane canvas 必须带页数说明。

## 验证

- `npx tsc -b` 通过；`npm run lint` 0 warning / 0 error；`npm test` 1072 条全过（测试文件 143→144）；`npm run build` 通过；`npm run check:docs` 238 条断言全过。
- 文档：5 份现行文档测试数 → 1072，「143 个」→「144 个」；tech-report 体积句 → JS 219.15 kB / gzip 82.01 kB / CSS 92,078 B。

## 说明

- 这是静态层：真实浏览器的窄屏竖屏、Tab 顺序、对比度走查仍需人工或带浏览器的环境；本轮不宣称已完成逐页走查。
