# 对话 430 · R589

用户报「网站没更新」。查 Actions：R587 与 R588 两次 Deploy 都在 Lint 步失败，线上因此停在 R586 的包。本地 `npm run lint` 复现：`src/labs/Pet.tsx` 第 49 行 `useRef(Date.now())` 被 react(purity) 判为渲染期调用不纯函数。

修法是 ref 先给 0，挂载后在第一支 effect 里赋当前时间；随后 lint 0 警、1023 测试、224 断言全过，build 202.24 kB / gzip 76.13 kB，把这条差距补进技术报告，再提交并重推 tag 触发部署。
