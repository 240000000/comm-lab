# R681 随堂挑战成绩记入学习报告（测 → 报告闭环）

## 需求

承接 R680 的学习报告：OpenMAIC 的「测验 → 报告」闭环里，测验成绩要能沉淀进报告。原来课包末尾的「本册挑战」只在当页显示一次成绩，不落盘。

## 过程

- 新增 `src/course/quizLog.ts`：`QuizRun { pack, at, total, right, wrong, skipped }`、`QUIZ_KEY = 'commlab.quiz.v1'`、`QUIZ_LIMIT = 60`；`parseQuizLog` 过滤坏记录（空课包、非有限时间、非整数/负数计数、总题为 0、对+错+跳 > 总题数）；`appendQuizRun` 追加并丢最旧；`quizSummary` 汇总轮数、答对、总题、跳过、正确率、最近 5 轮（新在前）与按包分布（轮数多在前、同轮数按字典序）。
- `src/labs/PackChallenge.tsx`：在最后一题点「看成绩」的事件里交卷落本机（不放进 effect，避免 cascading render 的 lint 警告）；成绩页显示「已记入学习报告（本机）」。
- `src/course/studyReport.ts`：`buildStudyReport` 收可选 `quizLog`，报告新增 `quiz`；Markdown 加「随堂挑战」节、CSV 加轮数、正确率与按包行。
- `src/labs/ReportPage.tsx`：读本机挑战记录传入报告，总览加「随堂挑战」卡，新增「随堂挑战」小节列出最近几轮。
- `src/labs/LimitsPage.tsx`：学习报告那条补上随堂挑战正确率说明。
- 测试：新增 `tests/quiz-log.test.ts` 4 条（解析容错、追加上限、汇总口径、报告联动）→ 1090→1094、测试文件 148。
- 文档数字同步 5 份现行文档，技术报告体积句改为 222.49 kB / gzip 82.85 kB / CSS 102,546 B。

## 结果

- `npm test` 1094 全过、tsc / lint / build 全过；`rounds.md` R681、`INDEX.md` 节与 `session-526.md` 同步。
