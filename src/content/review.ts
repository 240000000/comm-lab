/**
 * 预指导评语的原文与回应。站内页 `#/review` 与 `docs/评语对照.md` 用的是同一份口径：
 * 每一句评语都写清「对应什么、在哪能看到、哪些还没做到」，不把「做了」说成「解决了」。
 *
 * 这份数据只放文字，不放数字结论；数字由各页面现算（内容包、路径页、反例索引），
 * 避免评语页自己变成一处会过期的摘要。
 */
export type ReviewSection = {
  id: string
  /** 评语原句，一个字不改。 */
  claim: string
  /** 已经能现场核对的部分。 */
  now: string[]
  /** 还没做到、或不打算用功能数量回答的部分。 */
  next: string[]
}

export const REVIEW_SECTIONS: ReviewSection[] = [
  {
    id: 'general',
    claim: '不通用，我要学其它课程还是要用豆包/deepseek。',
    now: [
      '七本教材、五门课、三百多屏都放在同一套内容包里，屏上的参数、曲线、读数、失效判断是数据，不是写死的页面。',
      '交换格式 v1 一条命令导出、改完再导回；往返、覆盖、撞名、坏包四种情形有实跑记录。',
      '加一门新课用脚手架一条命令：生成可跑的单屏包、校验、登记课程表，并同步教材表与知识点计数。',
      '接入要多久写在「接入计时」里，机器时间按步骤记，不估。',
    ],
    next: [
      '范围只到信号与系统、数字信号处理、通信原理、电路分析、数字图像处理这类课；换一门课要重写屏，格式可以照抄。',
      '还没有第三方按 v1 真正接入过的实例，所以只敢说「结构上可迁移」。',
    ],
  },
  {
    id: 'specific',
    claim: '这个只解决作者的一个特定问题。',
    now: [
      '每一轮的改动都有可复跑的读数：单测、文档断言、构建、包自检；技术报告里同一组数字与仓库对得上。',
      '反例索引把「哪一屏的前提一拆就红」摊开；路径页显示每个包的红/只推曲线/无读数各几屏。',
      '边界、失败样本、依赖许可证都单独成文，评委不必看源码也能判断做了什么、没做什么。',
    ],
    next: [
      '屏幕仍然是「作者把原理讲透」的视角，不是从学生错题出发的推荐系统。',
      '不做账号、不做云端、不做 AI 问答；默认不调模型、不联网。',
    ],
  },
  {
    id: 'tutorial',
    claim: '更像 vibe coding 教程，而不是产品。',
    now: [
      '有课程视图、教师备课单、学习路径、排课表、反例索引、任务与答题模式，不是一堆散落的演示页。',
      '三十四屏挂「作者取舍」折叠块，回答「为什么这样画、换一种会怎样」。',
      '作品包里有格式文档、接入计时、许可证清单与三份 PDF；演示视频脚本另附。',
    ],
    next: [
      '没有账号体系、云端同步与 AI 问答，这一层不打算用功能数量去回答。',
      '主视频仍是旧旁白版本，重录与否待定。',
    ],
  },
]

export interface ReviewStats {
  packs: number
  courses: number
  points: number
}

/** 由内容包清单现算，页面不写死数字。 */
export function statsOf(entries: Array<{ course?: string; title: string; points: number }>): ReviewStats {
  const courses = new Set(entries.map((entry) => (entry.course ?? "").trim() || entry.title))
  return {
    packs: entries.length,
    courses: courses.size,
    points: entries.reduce((sum, entry) => sum + entry.points, 0),
  }
}
