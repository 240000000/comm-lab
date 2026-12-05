import type { AnswerReply } from "./provider.ts";

/**
 * 把模型回执翻成小窗里的几行话。
 *
 * 助教小窗没有答题页那块「头行 + 步骤 + 注意」的排版，只有一行一行的气泡；
 * 所以这里只做一件事：挑出能读的部分，排成顺序，别让小窗里出现空行。
 * 纯函数，方便单测；真正的排版（图标、折叠、引用块）仍留在页面层。
 */
export function answerLines(reply: AnswerReply): string[] {
  if (reply.status === "ok") {
    const lines: string[] = [reply.headline.trim()];
    for (const step of reply.steps.slice(0, 6)) {
      const text = step.trim();
      if (text) lines.push(text);
    }
    const caveat = reply.caveat?.trim();
    if (caveat) lines.push(`注意：${caveat}`);
    return lines.filter((line) => line.length > 0);
  }
  if (reply.status === "offline") {
    return ["识图没走通：这台机器没配模型端点，配好再试。"];
  }
  return [`识图没走通：${reply.message}`];
}
