/**
 * 题型模块登记表：一个题型 = 一个模块 = 一套滑块。
 *
 * 登记口径（三条）：
 * 1. 只登记「从习题里长出来」的模块——题面给定的量就是滑块，屏幕上的读数就是答案；
 * 2. `model` 必须同时出现在 core/course.ts 的 `KNOWLEDGE_CONTROLS` 里，否则页面上没有滑块；
 * 3. `anchors` 是这本书里的真题编号（章-题），`orphan: true` 表示在 201 道里找不到锚点，
 *    这种模块留着是因为它接的是「题型的骨架」，需要在后续补题（见 docs/criteria/R196）。
 */
import type { KnowledgeModelKind } from "../core/course.ts";

export type QuestionType = {
  id: string;
  model: KnowledgeModelKind;
  title: string;
  chapter: number;
  anchors: string[];
  orphan?: boolean;
};

export const QUESTION_TYPES: QuestionType[] = [
  { id: "signal-spectrum", model: "signal-spectrum", title: "确知信号频谱", chapter: 2, anchors: ["2-9", "2-10"] },
  { id: "random-process", model: "random-process", title: "随机过程过系统", chapter: 3, anchors: ["3-1", "3-6"] },
  { id: "analog-mod", model: "analog-mod", title: "模拟调制", chapter: 5, anchors: ["5-1", "5-2", "5-8"] },
  { id: "baseband-response", model: "baseband-response", title: "基带响应", chapter: 6, anchors: ["6-3", "6-4", "6-9"] },
  { id: "linecode-waveform", model: "linecode-waveform", title: "码型与差分码", chapter: 6, anchors: ["6-7", "7-5"] },
  { id: "power-link", model: "power-link", title: "链路预算", chapter: 7, anchors: ["7-3", "7-12", "13-8"] },
  { id: "ber-answer", model: "ber-answer", title: "误码率与 Es/N0", chapter: 7, anchors: ["7-7", "7-11", "7-15", "13-2"] },
  { id: "bw-rolloff", model: "bw-rolloff", title: "带宽与滚降", chapter: 7, anchors: ["7-16", "7-17"] },
  { id: "ook-threshold", model: "ook-threshold", title: "OOK 最佳门限", chapter: 7, anchors: ["7-6"] },
  { id: "phase-map", model: "phase-map", title: "QPSK/QDPSK 相位映射", chapter: 7, anchors: ["7-13", "7-14"] },
  { id: "sample-spec", model: "sample-spec", title: "抽样定理", chapter: 10, anchors: ["10-1", "10-2"] },
  { id: "rate-budget", model: "rate-budget", title: "码率预算", chapter: 10, anchors: [], orphan: true },
  { id: "code-distance", model: "code-distance", title: "码距与纠错能力", chapter: 11, anchors: ["11-2", "11-3", "11-4"] },
  { id: "block-cyclic", model: "block-cyclic", title: "分组码与循环码", chapter: 11, anchors: ["11-1", "11-5", "11-8"] },
  { id: "convolutional-code", model: "convolutional-code", title: "卷积码与 TCM", chapter: 11, anchors: ["11-16", "11-21", "11-22"] },
  { id: "pn-sequence", model: "pn-sequence", title: "m 序列", chapter: 12, anchors: ["12-1"] },
  { id: "barker-sync", model: "barker-sync", title: "巴克码与群同步", chapter: 13, anchors: ["13-4", "13-5", "13-6"] },
  { id: "sync-error", model: "sync-error", title: "同步误差", chapter: 13, anchors: ["13-3"] },
  { id: "channel-capacity", model: "shannon-limit", title: "信道容量", chapter: 13, anchors: ["13-7"] },
];

export function questionTypeOf(model: string): QuestionType | undefined {
  return QUESTION_TYPES.find((item) => item.model === model);
}

export const QUESTION_TYPE_COUNT = QUESTION_TYPES.length;
