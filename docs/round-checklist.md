# 每轮收尾清单

不管这轮改了多少东西，收尾都照着这张单子走一遍，走完再提交。漏项在 R3、R4 各发生过一次（INDEX 里没补当轮那行），所以第 6 条单独标出来。

1. **五条门禁**：`npx tsc -b`、`npm run lint`（0 warnings / 0 errors）、`npm test`（必须 `fail 0`）、`npm run build`、`npm run check:docs`。前四条过了再跑第五条，第五条报出的行号当轮就用。
2. **对数字**：`check:docs` 点名「文档写多少、实际多少」时，按它给的行号逐行改，不整批替换；`docs/tech-report.md` 里的体积句是散文，它不核对，要照这一轮 `dist/assets/index-*.js` 的字节手改。
3. **真页检查**：机器能管的交给 `npm run smoke:pages`（先 `npm run build`）：逐题型断言「默认档一条标红读数都没有 → 点『让它失效』后标红读数变多、整页文字变了 → 点『回到默认』后又归零」。**脚本管不到、仍要人眼看三样**：①标红读数的具体数值，和 `npm test` 算出来的是否一致；②结论那句话有没有点中题目（说的是「带宽不够」这类具体判断，而不是空话）；③图上的标注线有没有落在交点上（图是 canvas 画的，DOM 里取不到）。抽两三个题型看图就够，不必逐个。

   还要跑一遍 `node scripts/spot-check.mjs`（dev 在 5173）：它抽 20 个知识点，每个截「默认」「失效」两张图到 `docs/criteria/R306-真页抽样/`，任何一点默认档标红、或反例没有标红读数，就失败。图和数值都出来了再人眼扫一遍，比只看 `smoke:pages` 的计数可靠。
4. **存档三件套**：`docs/dialogues/<日期>-session-NN.md` 七节、`docs/rounds.md` 追加一行（显示宽度与上一行对齐，CJK 记 2）、`docs/dialogues/INDEX.md` 加 `### R轮次` 四行。
5. **只提交一次**：一个轮次一个 commit，说明写 `type(scope): 说明`（轮次由 tag 标记，不写进标题），正文列改动与门禁数字。
6. **补 INDEX 与打标**：`docs/dialogues/INDEX.md` 那一行必须和 commit 一起进；然后 `git tag -a R轮次 -m "…"`。**这条漏过两次，不再靠记性。**
7. **复跑 `check:docs`**：它断言「轮次表行数 = `git tag -l` 行数」，所以必须打完 tag 再跑，顺序反过来会假绿——R29 就因为先校验后打 tag 绿过一回。
8. **记一笔**：今日日志、白板进度、交接账本按需更新。
9. **不推送**：本仓库按约定只做本地提交与本地 tag，不 push、不传网盘；要给别人看时导出构建产物或截图。
10. **按字面跑一遍复跑命令**：`README.md` 第九节那张表的「怎么复跑」列，每条都照原样敲一遍——`npm test`、`npm run smoke:pages`、`node scripts/gen-coverage-ledger.ts --check`、`node scripts/gen-counter-audit.ts --check`。跑不通就改文档或改脚本，不能把文档当运行记录：R237 之前那条总账命令是「重新生成」，跑完必然绿，等于没验。

## 为什么是清单而不是记性

INDEX 的作用是让读者不必读完整份存档就知道每轮改了什么。它漏一行，那一轮在索引里就不存在了——看的人会以为这一段没做。这种事适合做成固定动作：每轮都做，做完打勾，不依赖当时记得。
