// R565 记账：rounds 行 / INDEX 分节 / session-410
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const width = (s) =>
  Array.from(s).reduce((n, ch) => n + (ch.codePointAt(0) > 0x2e80 ? 2 : 1), 0);

function pad(line) {
  const w = width(line);
  return w >= 349 ? line : line + ' '.repeat(349 - w);
}

const roundsPath = 'docs/rounds.md';
const raw = readFileSync(roundsPath, 'utf8');
const lines = raw.split('\n');
const row =
  '| R565 | 发布顺序补「先推 tag、再推 main」：Pages 工作流 checkout 时读不到新 tag，会让「提交条数 = tag 数」假红 | 只改文档 | 224 断言、1017 测试、commit-format 3 通过；无代码改动 |';
if (lines.some((line) => line.startsWith('| R565 '))) throw new Error('R565 行已存在');
// 在最后一个 | R 行之后插入，并把所有轮次行补到 349
let last = -1;
lines.forEach((line, i) => {
  if (/^\| R\d+ /.test(line)) last = i;
});
if (last < 0) throw new Error('找不到轮次行');
lines.splice(last + 1, 0, row);
const fixed = lines.map((line) => (/^\| R\d+ /.test(line) ? pad(line) : line));
writeFileSync(roundsPath, fixed.join('\n'), 'utf8');
console.log('rounds: R565 已插入，轮次行 =', fixed.filter((l) => /^\| R\d+ /.test(l)).length);

const indexPath = 'docs/dialogues/INDEX.md';
let index = readFileSync(indexPath, 'utf8');
if (index.includes('### R565 ')) throw new Error('INDEX 已有 R565');
index = index.trimEnd() + `

### R565 发布顺序补「先推 tag、再推 main」

- 根因：R564 先推 \`main\` 触发了 Pages 工作流，工作流 checkout 时远端还没有 \`R564\` tag，\`tests/commit-format.test.ts\` 的「提交条数 = tag 数」少 1，构建步骤假红；代码与 tag 本身都没问题，重跑就绿。
- README 发布顺序段补一条：推送也有顺序——先推 tag、后推 \`main\`；并说明这类假红的样子（提交条数 = tag 数、重推后即绿），免得下一轮再踩。
- 只改文档：224 条断言、1017 条测试、commit-format 3 条都绿。
`;
writeFileSync(indexPath, index, 'utf8');
console.log('INDEX: 已追加 R565');

const sessionPath = 'docs/dialogues/session-410.md';
if (existsSync(sessionPath)) throw new Error('session-410 已存在');
writeFileSync(
  sessionPath,
  `# 对话 410 · R565

用户问：Pages 上为什么还是旧构建？

查下来是发布顺序问题：上一轮先推了 \`main\`、后推 tag，Pages 工作流 checkout 时远端还没有新 tag，「一轮一提交」那条测试就少算一个 tag，构建步骤直接红，部署被跳过。

这一轮把顺序写进 README：先推 tag、再推 \`main\`；顺带说明这类假红长什么样。只改文档，224 条断言、1017 条测试都绿。
`,
  'utf8'
);
console.log('session-410: 已写');
