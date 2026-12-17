# R648 读数提示对象渲染白屏修复（全站 767）

## 需求

按「每个功能、滑块、按键是否正常」做真页全量检查。极值档跑到 680/767 时发现：一批知识点打开即白屏，页面里没有读数、没有控件，只剩空 body。

## 过程

- 根因：内容包里的 `readout.hint` 有两种形态，老内容是一句话，新内容包是 `{ formula, when }`。`src/labs/CoursePage.tsx` 与 `src/labs/PackPage.tsx` 直接把 `readout.hint` 放进 JSX，React 抛 `Objects are not valid as a React child`，整页卸载。单测与原有 smoke 都停在纯函数层，没有覆盖这条渲染路径。
- 核心修复：`src/core/course.ts` 增加 `ReadoutHint` 类型与 `hintText()`，字符串原样返回，公式对象收成「公式：…；适用：…」一句；`src/labs/ReadoutHint.tsx` 统一渲染。
- 链路修复：`src/content/schema.ts` 的 `PackReadout.hint` 改成 `ReadoutHint` 并加形态校验；`src/content/packs.ts` 的搜索文本、`src/course/challenge.ts` 的挑战题提示都走 `hintText()`；`CoursePage`、`PackPage` 改用 `ReadoutHint` 组件。
- 内容修正：`mit-dtft` 的 `w` 参数 `max = 3.14`、`step = 0.1`，浏览器把 max 回读成 3.1，滑块到不了声明的上界。`step` 改成 0.01；`validatePack` 增加「max 必须在档位上」的校验，以后同类问题在内容层就拦下。
- 回归：新增 `tests/content-hint.test.ts` 两条（格式器与全站 767 点提示可渲染）；`scripts/click-audit.mjs` 增加 `#/pack?id=signals&kp=sig-jitter` 的「让它失效」用例；`scripts/spot-extremes.mjs` 增加 `--out`，本轮证据落 `docs/criteria/R648-极值档.json`。

## 结果

- `npm test`：1039 条，1039 通过，0 失败。
- `npm run check:docs`：238 条断言，0 处不符。
- `tsc -b`、`npm run lint`、`npm run build`：全过。
- 真页：`smoke:pages` 19/19；`smoke:clicks` 12/12（含新课包页用例）；`smoke:dock` 通过；极值档 767/767。

## 改动

- `src/core/course.ts`、`src/labs/ReadoutHint.tsx`（新增）
- `src/content/schema.ts`、`src/content/packs.ts`、`src/course/challenge.ts`
- `src/labs/CoursePage.tsx`、`src/labs/PackPage.tsx`
- `tests/content-hint.test.ts`（新增）、`tests/course.test.ts`、`tests/build-size.test.ts` 附近文档数字
- `scripts/click-audit.mjs`、`scripts/spot-extremes.mjs`
- `public/content/mit6003/course.json`
- `README.md`、`docs/preview.md`、`docs/tech-report.md`、`docs/works-intro.md`、`docs/评语对照.md`、`docs/criteria/R250-真页点击.md`、`docs/criteria/R648-极值档.json`、`docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-493.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。
- `npm run smoke:pages`、`npm run smoke:clicks`、`npm run smoke:dock`。
- `node scripts/spot-extremes.mjs --out docs/criteria/R648-极值档.json`。

## 遗留

- 主视频仍是 R149 时期内容，未重录。
- 国赛报名、网盘作品包与 B 站标题/简介仍需按国赛口径更新。
