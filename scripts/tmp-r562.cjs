const fs = require('node:fs');
const width = (s) => [...s].reduce((n, c) => n + (/[\u2E80-\uFFFF]/.test(c) ? 2 : 1), 0);
const W = 349;

const row = '| R562 | 2026-12-08 | 首屏「六件事」补搜一屏入口，数字覆盖表随 README 行号重生成 |';
const rounds = fs.readFileSync('docs/rounds.md', 'utf8').split('\n');
const idx = rounds.findIndex((l) => l.startsWith('| R561 |'));
rounds[idx + 1] = row + ' '.repeat(Math.max(0, W - width(row)));
fs.writeFileSync('docs/rounds.md', rounds.join('\n'));

const body = [
  '### R562 首屏六件事补搜一屏入口',
  '',
  'README 首屏「打开就能做的五件事」改为「六件事」，新增第 6 条：找不到一屏就直接搜 `#/search`，输屏名、题干说法或章号，结果直达那一屏，索引在浏览器里用内容包现建、不请求后端。README 插行后行号整体下移，`docs/criteria/R244-数字覆盖.md` 随之重生成（16 行不核、3 行已上断言）。check:docs 224 条断言（README 21）0 不符，1013 条测试全过。',
  '',
].join('\n');
fs.appendFileSync('docs/dialogues/INDEX.md', body);

fs.writeFileSync(
  'docs/dialogues/session-408.md',
  [
    '# 会话 408 · R562',
    '',
    '- 时间：2026-12-08 22:53–22:58',
    '- 内容：README 首屏清单从五件扩到六件，补「找不到一屏就直接搜」；重生成数字覆盖表。',
    '- 读数：check:docs 224 断言 0 不符；npm test 1013 通过 0 失败。',
    '',
  ].join('\n'),
);
console.log('r562 bookkeeping written');
