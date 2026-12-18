# R676 修复首页 CardArt 的 aria-hidden 类型与产物字节（全站）

## 需求

R675 首页卡片缩略图 `CardArt` 把 `aria-hidden` 写成字符串 `"true"`，TypeScript 构建失败，GitHub Actions R675 红灯；同时产物字节需要按最新 build 回填。

## 过程

- `CardArt` 的公共 SVG 属性改为布尔 `aria-hidden: true`，通过 `tsc -b`。
- `docs/tech-report.md` 的产物句更新为 `221.5 kB / gzip 82.51 kB / css 92,367 B`。
- 首页四张功能卡保留缩略图；课程页顶部已压缩。

## 结果

- `npm test`：1075 条全过。
- `npm run check:docs`：238 条断言 0 不符。
- `npx tsc -b`、`npm run lint`、`npm run build` 全过。

## 改动

- `src/App.tsx`
- `docs/tech-report.md`
- `docs/rounds.md`、`docs/dialogues/INDEX.md`、`docs/dialogues/session-521.md`

## 验证

- `npm test`、`npm run check:docs`、`npx tsc -b`、`npm run lint`、`npm run build`。

## 遗留

- 主视频仍是 R149 时期内容。
- 国赛报名、网盘与 B 站外部材料仍需更新。
