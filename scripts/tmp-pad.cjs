const fs = require('node:fs')
const WIDTH = 349
const width = (s) => Array.from(s).reduce((n, ch) => n + (ch.codePointAt(0) > 0x2e80 ? 2 : 1), 0)
const pad = (s) => (width(s) >= WIDTH ? s : s + ' '.repeat(WIDTH - width(s)))

const path = 'docs/rounds.md'
const lines = fs.readFileSync(path, 'utf8').split(/\r?\n/)
let last = lines.length - 1
while (last >= 0 && lines[last].trim() === '') last -= 1
const out = lines.slice(0, last + 1).map((line, i) => (i >= last - 1 ? pad(line.replace(/\s+$/, '')) : line))
fs.writeFileSync(path, out.join('\n') + '\n', 'utf8')
console.log('padded last two rows:', out.slice(last - 1, last + 1).map(width).join(','))
