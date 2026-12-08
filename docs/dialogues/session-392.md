# session-392：起新课一条命令（R542）

目标：回应评语「不通用，我要学其它课程还是要用豆包/deepseek」。R537 的实测里，脚手架之后仍要手补三处文档；这一轮把这三步做成开关。

做法：`scripts/content-scaffold.ts` 加 `--sync-docs`——写完 `course.json` 与 `index.json` 后，找 `docs/criteria/R267-内容包规范.md` 的课程分布表插一行，改 README 首句的三个数，再依次跑 `gen-counter-audit.ts` 与 `gen-number-audit.ts`。`--major` 默认「通信工程」，也修了原先把专业写成课程名的 bug。

外环实测：在 `git worktree add --detach` 的干净目录里起「应用光学」新课，1.0 s 建包并同步文档，`npm test` 990 绿 11.9 s，导出 0.1 s / 1887 字节，导入体检 0.1 s。没有改动任何框架代码。

文档：`docs/接入计时.md` 加「外环：从零起一门新课」表，把旧卡点 1 标注为 R542 已修；`docs/评语对照.md` 两处「仍要手补」改为一条命令。

卡点：worktree 里没有 `node_modules`，测试报 `Cannot find package 'react'`，junction 链接后通过——这是环境问题，不是接入步骤。
