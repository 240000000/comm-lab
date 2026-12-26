import {
  KNOWLEDGE_POINTS,
  KNOWLEDGE_TOTAL,
  knowledgeById,
  type KnowledgePoint,
} from "./knowledge.ts";
import { hitReason, searchKnowledge } from "./knowledgeSearch.ts";

/**
 * 数字人这一层的话术：把一句人话变成一句回话。
 *
 * 单轮的 `answerFor` 只够「一问一答」，用户接着问「再说细一点」「下一题」
 * 就只能干瞪眼。这里补上上下文：每条回话都把命中的 `pointId` 记在回合里，
 * 追问时按「上一屏」继续展开，不认识的词仍然老实说找不到。
 *
 * 仍然是纯函数：不碰 DOM、不读 localStorage，测试可以直接喂一串回合进来。
 */
export type TalkRole = "me" | "ai";

export type TalkTurn = {
  who: TalkRole;
  text: string;
  /** 这一句 AI 回话落在哪个知识点上：追问就靠它接上下文。 */
  pointId?: string;
};

export type TalkReply =
  | { kind: "hit"; text: string; href: string; pointId: string }
  | { kind: "detail"; text: string; href: string; pointId: string }
  | { kind: "quiz"; text: string; href: string; pointId: string }
  | { kind: "next"; text: string; href: string; pointId: string }
  | { kind: "chat"; text: string }
  | { kind: "miss"; text: string };

/** 只有 ready 的条目能当答案：占位条目没有可打开的屏。 */
const READY = KNOWLEDGE_POINTS.filter((item) => item.status === "ready");

export const ASSISTANT_MISS = `这个我没在 ${KNOWLEDGE_TOTAL} 个知识点里找到对得上的。换个说法，或者直接去课程视图一屏一屏看。`;

/**
 * 口语别名表：题干里没写的叫法，学生张嘴就是这么说。
 *
 * 「香农公式」四个字在知识点里只出现在 `1-capacity` 的反例说明里，
 * 按词面检索会被「公式」二字抢到第 4 章的链路预算上去。这里先按
 * 行话落到那一屏，落不到的再交给检索。
 */
const TOPIC_HINTS: ReadonlyArray<{ pattern: RegExp; id: string }> = [
  { pattern: /香农|信道容量|shannon/i, id: "1-capacity" },
];

function hintPoint(text: string): KnowledgePoint | null {
  for (const hint of TOPIC_HINTS) {
    if (!hint.pattern.test(text)) continue;
    const point = knowledgeById(hint.id);
    if (point && point.status === "ready") return point;
  }
  return null;
}

/** 追问的三种口吻：说细一点、出个题、换个屏。 */
const WANT_DETAIL = /(细|详细|具体|展开|多说|讲深|为什么这样|怎么说)/;
const WANT_QUIZ = /((出|做|来|考|测).{0,2}题)|(考|测).{0,2}我|小测|自测|练一?练/;
const WANT_NEXT = /下一(个|条|屏|章)|换一(个|条|屏)|还有别的|再来一(个|条|屏)|别的知识点/;

const HELLO = /^(你好|您好|在吗|在不在|嗨|hi|hello)/i;
const THANKS = /谢谢|辛苦|感谢|受教/;
const BYE = /再见|拜拜|回头见|晚安/;
const ABILITY = /(你能|你会|可以|能做|都会|都会点?).{0,4}(什么|啥|哪些)|本事|功能|会点什么/;
const SELF = /你是谁|你叫什么|介绍(一下)?你|你是什么/;
const VOICE = /声音|说话|听不见|朗读/;

export function hrefFor(point: KnowledgePoint): string {
  return `#/course?no=${point.no}&kp=${point.id}`;
}

/** 从上往下找最近一次落在知识点上的回话：追问只认这一条。 */
export function lastPoint(turns: readonly TalkTurn[]): KnowledgePoint | null {
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const turn = turns[i];
    if (turn.who !== "ai" || !turn.pointId) continue;
    const point = knowledgeById(turn.pointId);
    if (point) return point;
  }
  return null;
}

/** 同一章里的下一屏；已经是本章最后一屏就绕回全站第一条。 */
export function neighbourPoint(point: KnowledgePoint): KnowledgePoint {
  const index = READY.findIndex((item) => item.id === point.id);
  if (index < 0) return READY[0];
  return READY[(index + 1) % READY.length];
}

export function detailText(point: KnowledgePoint): string {
  return `第 ${point.no} 章「${point.title}」这一屏，要你回答的是：${point.question} 默认那一档是站得住的；点「让它失效」会拨到反例档——${point.failNote}`;
}

export function quizText(point: KnowledgePoint): string {
  return `先别翻屏：${point.question} 想好了再点「打开这一屏」，对着读数和图验一遍，答没答对自己一眼就看得出来。`;
}

function smalltalk(query: string): string | null {
  if (HELLO.test(query)) return "在。问一句就行，比如「眼图为什么会闭上」。";
  if (SELF.test(query)) {
    return "我是这台站里的助教：本地检索，不联网也能答。名字还没起，你想叫什么都行。";
  }
  if (ABILITY.test(query)) {
    return `我知道 ${KNOWLEDGE_TOTAL} 个知识点，每条都是一个能拖的仿真屏。你问一句人话，我按标题、题干、反例里的词去对；对上了给你编号和链接，对不上我就直说找不到，不编。`;
  }
  if (VOICE.test(query)) {
    return "声音默认是云端 D2 音色（文本发给 TTS 端点合成、不存），端点不通或断网就回退浏览器自带合成；右上角能关，关掉之后我只张嘴不出声，字照旧打全。";
  }
  if (THANKS.test(query)) return "不客气。还有哪一屏想拆开看？";
  if (BYE.test(query)) return "回头见。下次接着从这一屏往下看就行。";
  return null;
}

/**
 * 多轮入口：先认追问口吻（要上下文），再认寒暄（要短），最后才检索。
 *
 * 顺序不能反：`怎么用`、`声音` 这种词在知识点里也有，先检索就会把
 * 「香农公式怎么用」答成「你能讲什么」——R254 前的老 bug 就是这么来的。
 */
export function answerFor(query: string, turns: readonly TalkTurn[] = []): TalkReply {
  const text = query.trim();
  if (!text) return { kind: "chat", text: "你想问哪一章的事？" };

  const previous = lastPoint(turns);

  if (previous) {
    if (WANT_QUIZ.test(text)) {
      return { kind: "quiz", text: quizText(previous), href: hrefFor(previous), pointId: previous.id };
    }
    if (WANT_NEXT.test(text)) {
      const next = neighbourPoint(previous);
      return {
        kind: "next",
        text: `换一屏：第 ${next.no} 章「${next.title}」——${next.question}`,
        href: hrefFor(next),
        pointId: next.id,
      };
    }
    if (WANT_DETAIL.test(text)) {
      return {
        kind: "detail",
        text: detailText(previous),
        href: hrefFor(previous),
        pointId: previous.id,
      };
    }
  }

  const chat = smalltalk(text);
  if (chat) return { kind: "chat", text: chat };

  const hinted = hintPoint(text);
  if (hinted) {
    return {
      kind: "hit",
      pointId: hinted.id,
      text: `${hinted.title}（第 ${hinted.no} 章）：要你回答的是「${hinted.question}」；这一节的结论：${hinted.summary}`,
      href: hrefFor(hinted),
    };
  }

  const hit = searchKnowledge(text, READY);
  if (!hit) return { kind: "miss", text: ASSISTANT_MISS };

  const { point } = hit;
  return {
    kind: "hit",
    pointId: point.id,
    text: `${point.title}（第 ${point.no} 章）：${hitReason(hit)}；这一节的结论：${point.summary}`,
    href: hrefFor(point),
  };
}
