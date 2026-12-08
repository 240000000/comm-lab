const fs = require('node:fs')
const WIDTH = 349

const roundsPath = 'docs/rounds.md'
const row = [
  '| R563 | 作品介绍预览补「搜一屏」入口；首页卡片数从「四张」改为「六张」（实际 6 张）；工程入口卡位置从「首页下方」改为「课程视图页底部」 | 只改文档 | check:docs 224 断言（preview 14、works-intro 17）0 不符；1013 测试通过；无代码改动 |',
]
let text = fs.readFileSync(roundsPath, 'utf8')
const lines = text.split(/\r?\n/)
let last = lines.length - 1
while (last >= 0 && lines[last].trim() === '') last -= 1
const fixed = lines.map((line, i) => (i === last ? line.replace(/\s+$/, '') : line))
const padded = fixed[last].length > WIDTH ? fixed[last] : fixed[last] + ' '.repeat(WIDTH - fixed[last].length)
const out = fixed.slice(0, last).concat([padded, row[0]]).join('\n') + '\n'
fs.writeFileSync(roundsPath, out, 'utf8')

const indexPath = 'docs/dialogues/INDEX.md'
fs.appendFileSync(indexPath, '\n### R563 作品介绍补搜屏入口，首页卡片数改正\n\n- 搜屏页上线后，作品介绍预览的「六件事」还停在旧清单：补一句页脚「搜一屏」直达那一屏。\n- 首页实际是六张卡（课程、答题、QAM、卷积码、OFDM、任务模式），预览写「四张」、正文写「另外三张」，一并改；工程入口卡在课程视图页底部，不在首页。\n', 'utf8')

fs.writeFileSync(
  'docs/dialogues/session-409.md',
  '# 对话 409 · R563\n\n用户问：还有哪里口径不对？\n\n这一轮只改两份介绍文档：预览页第六件事补搜屏入口；首页卡片数从「四张」改「六张」，并把「首页下方入口卡」改成「课程视图页底部」。数字没动，check:docs 224 条与 1013 条测试都绿。\n',
  'utf8')

console.log('r563 bookkeeping written')
