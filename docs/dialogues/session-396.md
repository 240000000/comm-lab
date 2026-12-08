# R546 · 评语对照补现场核对

目标：让评委不必翻源码，就能按文档里的命令逐条核对承诺。

做法：三节各补一条「现场核对」——交换包用 `node scripts/content-export.ts comm 交换包.json` 与 `node scripts/content-import.ts 交换包.json --dry-run`，四场景实跑记录指向 `docs/archive/R513-交换包四场景.txt`；反例索引与路径页体检指向 `#/counterexamples`、`#/path`；交付物用 `npm test`、`npm run check:docs`、`node scripts/pack.mjs --tag <轮次>` 三条命令。

坑：`tests/readme-commands.test.ts` 会校验文档里出现的每个 `npm run x` 都在 package.json 里；`exchange:demo` 不是脚本，被拒后改成真实命令。

验收：992 测试 / 125 文件；check:docs 224 断言 0 不符。
