const fs = require('fs');

const width = (s) => Array.from(s).reduce((n, ch) => n + (ch.codePointAt(0) > 0x2e80 ? 2 : 1), 0);
const pad = (s) => s + ' '.repeat(Math.max(0, 349 - width(s)));

const roundsPath = 'docs/rounds.md';
let rounds = fs.readFileSync(roundsPath, 'utf8');
const row = pad('| R564 | 搜屏空态给三条去向，路径页有错题先回那一屏，学习状态可导出导入 | 只改代码与文档 | 1017 测试通过；check:docs 224 断言（README 21、preview 14、tech-report 101、works-intro 17、提交说明 6）0 不符；build index-BTPFUrGH.js 193.64 kB |');
if (!rounds.includes('| R564 |')) {
  rounds = rounds.replace(/\s*$/, '\n') + row + '\n';
}
// 每行都补到 349：`\s*$` 会吞掉最后一行原有的补白，这里统一重排一次。
rounds = rounds.split('\n').map((line) => (line.startsWith('| R') ? pad(line.replace(/\s+$/, '')) : line)).join('\n');
fs.writeFileSync(roundsPath, rounds);

const indexPath = 'docs/dialogues/INDEX.md';
let index = fs.readFileSync(indexPath, 'utf8');
if (!index.includes('### R564')) {
  index = index.replace(/\s*$/, '\n') + [
    '',
    '### R564 搜屏空态给去向，路径页先回错题，学习状态可导出',
    '',
    '- 搜屏没结果时不再只说「换个词」：列三条去向（换说法、去课程视图或内容包、照 `docs/交换格式.md` 写 JSON 用 `npm run content:import` 导入）。',
    '- 路径页有错题时，第一行先给「你踩过：… → 先回这一屏」，再回原来的顺序；新增「导出学习状态 / 导入学习状态」，复习记录、上次看到哪一屏、错题本一起装进一个 JSON。',
    '- 评语对照与技术报告 8.6 同步：学习状态只在本机、可导出导入；换机器要手动带文件，仍然没有账号与云端。',
  ].join('\n') + '\n';
  fs.writeFileSync(indexPath, index);
}

const sessionPath = 'docs/dialogues/session-409.md';
if (!fs.existsSync(sessionPath)) {
  fs.writeFileSync(sessionPath, [
    '# R564 搜屏空态、路径页先回错题、学习状态导出',
    '',
    '用户要求：继续解决评语指出的问题，并与 WorkBuddy 讨论。WorkBuddy 本轮给了五条，采纳其中三条能在本地做的：',
    '',
    '- ① `#/search` 空结果给三条去向，评语页同步；',
    '- ③ 路径页有错题时先给「先回这一屏」，再回原顺序；',
    '- ⑤ 学习状态（复习记录、上次看到哪一屏、错题本）导出/导入成一个 JSON。',
    '',
    '另两条是用户侧动作（请一位非作者独立导入建包、录 90–120 秒产品演示替换主视频），未动。',
    '',
    '## 实现',
    '',
    '- `src/answer/stateFile.ts`：`packState` / `stateText` / `parseState` / `applyState`，版本 1，坏文件返回 null，合并时复习记录去重、进度取更晚、错题本按上限截断。',
    '- `src/answer/mistakeBook.ts`：加 `mergeMistakes`。',
    '- `src/labs/SearchPage.tsx`：空结果三条去向。',
    '- `src/labs/PathPage.tsx`：导出/导入按钮；有错题时先给「先回这一屏」。',
    '- `tests/state-file.test.ts`：四条用例（往返、坏文件、合并优先级、上限）。',
    '',
    '## 读数',
    '',
    '- 测试 1017 通过；check:docs 224 断言 0 不符；lint 0；build `index-BTPFUrGH.js` 193.64 kB（gzip 73.18 kB）、`index-DWEH31xM.css` 74,646 B。',
    '- UI 实测走 `npm run dev`（`vite preview` 的 base 是 `/`，构建产物里的 `/comm-lab/assets/*` 会 404）：`#/path` 两个状态按钮与七门课正常，`#/search?q=zzz` 三条去向正常。',
  ].join('\n') + '\n');
}
