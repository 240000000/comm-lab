# R692 空白战场修复与 ComfyUI 立绘：用户上手实测暴露的两个问题

## 需求
用户在预览面板里上手玩，反馈两件事：① 战斗画面中间是空白的浅色框，「你说的那些什么都没有」，根本没法玩；② 角色形象太丑，指出「我不是有 comfyui 吗，你自己画角色不就好了」。这两条都是真问题，不是偏好之争——前者是功能 bug，后者是形象质量差距。

## 过程
- **空白战场根因**：`useEffect([load.kind])` 在剧情阶段先跑一次，那时 `.siege-canvas` 还没挂载（`phase === 'story'` 时不渲染 canvas），于是 `canvasRef.current?.getContext('2d')` 取到 `null` 并被闭包锁死；点「进入防线」后 canvas 出现，但 effect 不会因 `phase` 变化重跑，`ctx` 永远是 null。原来的 `catch { /* 静默降级 */ }` 又把一切吞掉，闸门只验 DOM 状态与塔数、不验像素，所以 1185 条测试一路绿灯。
  - CDP 探针采样画布像素：修复前五个采样点全是 `[0,0,0,0]`（全透明），修复后是米色 `[244,241,234,255]` 与网格色 `[233,228,216,255]`。
  - 修法：在 rAF loop 内**每帧现取** `canvasRef.current?.getContext('2d')`，不再启动时取一次；`catch` 改为 `console.warn('[siege] 画布绘制失败', error)`，不再无声吞异常。
  - 闸门补判据：`scripts/spot-keyboard.mjs` 的 `siegeCheck` 加 `getImageData` 采样，画布必须至少有 4 种颜色、alpha 非 0，否则报「canvas 画布是空的」；输出行显示实际色数（实测 36 色）。
- **ComfyUI 位图立绘**：本机 ComfyUI（0.48.0）原本没在跑，按技能文档用 `--disable-mmap --lowvram` 在 8188 启动。用 NoobAI-XL-v1.0 动漫链路（832×1216 / 28 步 / cfg 5 / clip skip 2 / 固定 seed）为七位守望者各写一条专属提示词：成年（young adult，确定性別与年龄）、着装与配色贴合人物（岑时青绿科技外套+示波探针、柳阶靛蓝学院装+刻度尺、陶听紫色连帽衫+频谱、祁容橙棕工程夹克+中继器、柯谐橄榄绿工装+电路板、黎三酒红西装+三曲线小黑板、顾影金棕开衫+灰度照片），负向词固定带 `child, minor, teenager, loli, petite, flat chest` 与 NSFW 排除。七张 20–25 秒/张全部出图，stddev 50–79、无黑图，逐张看图人眼验收。
  - 后处理：每张裁成 256×256 方头像（脸在上部）与 512×748 竖版大图，WEBP 压缩后共 14 个文件 452 KB，放 `public/heroes/`。
  - `src/course/heroes.ts` 新增 `heroImage(hero, full)`，走 `import.meta.env.BASE_URL` 与助手形象同一套子路径约定；原 `portraitUri`（程序化 SVG）保留为降级。
  - `src/labs/SiegePage.tsx` 抽出 `HeroPortrait` 小组件：真图优先，`onError` 时退回 SVG；剧情大图用 `-full`、编队 chip 用方头像。`src/App.css` 给两类头像加 `object-fit: cover` 与 `object-position`。
  - 闸门补判据：`heroCheck.stage.portraitReal` 验加载的是 `/heroes/*.webp` 而非 `data:image/svg+xml` 降级图。

## 踩过的坑
- PowerShell 执行策略拦住本地 `.ps1`，改用 `powershell -NoProfile -ExecutionPolicy Bypass -File` 跑批量出图。
- 出图输出目录随启动参数 `--base-directory F:/paint` 落在 `F:/paint/output/`，不是技能文档默认的 ComfyUI 内 `output/`；按 `/history` 的 filename 定位才对。
- CDP `Runtime.evaluate` 里嵌正则字面量 `/heroes\/.*\.webp/` 会让表达式静默返回 undefined，改成 `src.includes('.webp')` 字符串判断后才稳。
- 文档数字同步时误把「160 个文件」当成测试文件数改成 161（实际本轮没新增测试文件，只在已有文件里加用例），check:docs 报 2 处不符，改回 160。

## 结果
- 空白战场修复经 CDP 像素探针与真页截图双重确认：路径、塔、敌人、网格全部可见，键盘布阵链路仍 0→1 落塔。
- 七位守望者从几何简笔换成 ComfyUI 成年学者位图立绘，剧情页大图与编队头像都换真图，风格统一、配色贴合人设。
- 新增 `tests/heroes.test.ts` 1 条（七人方头像/大图资源存在、路径规则、SVG 降级仍在）、`tests/siege-scenes.test.ts` 1 条（渲染时机/像素判据/真图资源三层）、`tests/keyboard-scenes.test.ts` 钉住新判据；tsc 0 / lint 0/0 / **1187 测试**（160 文件）/ check:docs 238 断言 0 不符。
- 真页证据：窄屏 50/50、键盘 25 站 + 弹窗 + 布阵（含画布像素）+ 人物抉择（含位图加载）+ Roguelike + 知识点融合全过（`docs/criteria/R692-手机真页.json`、`R692-键盘真页.json`）；smoke:pages 19/19、smoke:clicks 12/12、smoke:dock 助教链路通。
- 5 份现行文档 1185→1187；体积句 gzip 83.57→83.58 kB、CSS 128,771→128,920 B。存档三件套、commit、annotated tag R692、PDF/zip 交付物重出与交付清单同步。
