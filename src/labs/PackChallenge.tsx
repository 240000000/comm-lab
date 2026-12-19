import { useMemo, useRef, useState } from "react";
import type { CoursePack } from "../content/schema.ts";
import { challengeQuestions, judgeChallenge, type ChallengeQuestion } from "../course/challenge.ts";
import { packHash } from "../router.ts";
import { QUIZ_KEY, appendQuizRun, parseQuizLog, serializeQuizLog } from "../course/quizLog.ts";

type Answer = { question: ChallengeQuestion; input: string; verdict: "right" | "wrong" | "skipped" };

function nextQuestion(pack: CoursePack): ChallengeQuestion[] {
  return challengeQuestions(pack, 5, Math.random);
}

/** 课包末尾的挑战题：答完再回去拖滑块。题面与答案都从当前内容包现算。 */
export function PackChallenge({ pack }: { pack: CoursePack }) {
  const [round, setRound] = useState(0);
  const questions = useMemo(() => nextQuestion(pack), [pack, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState("");
  const [checked, setChecked] = useState<"right" | "wrong" | "skipped" | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [logged, setLogged] = useState(false);
  const loggedRef = useRef(false);

  const question = questions[index];
  const total = questions.length;

  const start = () => {
    setStarted(true);
    setIndex(0);
    setDraft("");
    setChecked(null);
    setAnswers([]);
    setLogged(false);
    loggedRef.current = false;
  };

  const retry = () => {
    setRound((value) => value + 1);
    start();
  };

  const submit = () => {
    if (!question || checked) return;
    const verdict = judgeChallenge(question, draft);
    if (verdict === "empty") return;
    setChecked(verdict);
    setAnswers((list) => [...list, { question, input: draft.trim(), verdict }]);
  };

  const skip = () => {
    if (!question || checked) return;
    setChecked("skipped");
    setAnswers((list) => [...list, { question, input: "", verdict: "skipped" }]);
  };

  const next = () => {
    // 最后一题点「看成绩」时交卷：把这一轮成绩记到本机（commlab.quiz.v1），学习报告据此算正确率。
    if (index === total - 1 && !loggedRef.current) {
      loggedRef.current = true;
      const countOf = (verdict: Answer["verdict"]) =>
        answers.filter((item) => item.verdict === verdict).length;
      try {
        const nextLog = appendQuizRun(parseQuizLog(window.localStorage.getItem(QUIZ_KEY)), {
          pack: pack.id,
          at: Date.now(),
          total,
          right: countOf("right"),
          wrong: countOf("wrong"),
          skipped: countOf("skipped"),
        });
        window.localStorage.setItem(QUIZ_KEY, serializeQuizLog(nextLog));
        setLogged(true);
      } catch {
        // 存储不可用时不拦成绩页，只是这轮不进报告。
        setLogged(false);
      }
    }
    setIndex((value) => value + 1);
    setDraft("");
    setChecked(null);
  };

  if (total === 0) return null;

  if (!started) {
    return (
      <section className="pack-challenge" aria-label="本册挑战题">
        <header>
          <h2>本册挑战</h2>
          <p>{total} 道题，题目和答案都直接从这本内容包里算出来；先答再回去拖滑块。</p>
          <button type="button" className="pack-challenge-start" onClick={start}>
            开始挑战
          </button>
        </header>
      </section>
    );
  }

  if (index >= total) {
    const rightCount = answers.filter((item) => item.verdict === "right").length;
    return (
      <section className="pack-challenge" aria-label="本册挑战题结果">
        <h2>挑战结束：答对 {rightCount} / {total}</h2>
        {logged ? (
          <p className="pack-challenge-logged">
            已记入<a href="#/report">学习报告</a>（本机）。
          </p>
        ) : null}
        <ol className="pack-challenge-result">
          {answers.map((item) => (
            <li key={item.question.pointId}>
              <span className="pack-challenge-mark" aria-label={item.verdict === "right" ? "答对" : item.verdict === "wrong" ? "答错" : "跳过"}>
                {item.verdict === "right" ? "对" : item.verdict === "wrong" ? "错" : "跳"}
              </span>
              <a href={packHash(pack.id, item.question.pointId)}>{item.question.title}</a>
              <span>{item.question.label}：{item.question.valueText}</span>
            </li>
          ))}
        </ol>
        <button type="button" className="pack-challenge-start" onClick={retry}>
          再来一组
        </button>
      </section>
    );
  }

  const effective = checked ?? null;
  const isLast = index === total - 1;

  return (
    <section className="pack-challenge" aria-label="本册挑战题">
      <header>
        <span className="pack-challenge-progress">
          第 {index + 1} / {total} 题
        </span>
        <button type="button" className="pack-challenge-quit" onClick={() => setStarted(false)}>
          收起
        </button>
      </header>
      <h3>{question.title}</h3>
      <p className="pack-challenge-question">{question.question}</p>
      <p className="pack-challenge-ask">
        问：在默认参数下，「{question.label}」是多少？
      </p>
      <form
        className="pack-challenge-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          aria-label="填写数值"
          placeholder="填数字"
          value={draft}
          disabled={effective !== null}
          onChange={(event) => setDraft(event.target.value)}
        />
        {question.unit ? <span className="pack-challenge-unit">{question.unit}</span> : null}
        {effective === null ? (
          <>
            <button type="submit" className="pack-challenge-submit" disabled={!draft.trim()}>
              提交答案
            </button>
            <button type="button" className="pack-challenge-skip" onClick={skip}>
              看答案
            </button>
          </>
        ) : null}
      </form>
      {effective ? (
        <p className={`pack-challenge-feedback is-${effective}`}>
          {effective === "right"
            ? `答对了：${question.label} = ${question.valueText}。`
            : effective === "skipped"
              ? `答案是 ${question.label} = ${question.valueText}。`
              : `不对：应该是 ${question.label} = ${question.valueText}。`}
          {question.hint ? ` ${question.hint}` : ""}
        </p>
      ) : null}
      {effective ? (
        <>
          <p className="pack-challenge-conclusion">{question.conclusion}</p>
          <a className="pack-challenge-open" href={packHash(pack.id, question.pointId)}>
            去这屏自己拖一遍 →
          </a>
          <button type="button" className="pack-challenge-start" onClick={next}>
            {isLast ? "看成绩" : "下一题"}
          </button>
        </>
      ) : null}
    </section>
  );
}
