/**
 * 十三章闯关引擎（arcade.ts）单测。
 *
 * 钉住：13 章归类把 767 屏一分不剩、七本书都在；每章三类题现算得出且答案自洽；
 * 同章同 seed 可复现；判分越界判错、连击计分与通关星级、坏进度记录被滤掉、汇总口径。
 * 全用真实内容包（不造玩具数据），加书加屏后这几条会跟着变，但断言写的是不变量。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { CoursePack } from '../src/content/schema.ts'
import { TOPICS } from '../src/course/concepts.ts'
import {
  GAME_KEY,
  GAME_LIMIT,
  GAME_ROUND_SIZE,
  appendGameRun,
  chapterOfPoint,
  gameChapters,
  gameRound,
  gameSummary,
  judgeAnswer,
  parseGameLog,
  scoreRound,
  serializeGameLog,
  type GameRun,
} from '../src/course/arcade.ts'

const index = JSON.parse(
  readFileSync(new URL('../public/content/index.json', import.meta.url), 'utf8'),
) as { packs: Array<{ id: string; path: string }> }
const packs: CoursePack[] = index.packs.map((entry) =>
  JSON.parse(readFileSync(new URL(`../public/content/${entry.path}`, import.meta.url), 'utf8')) as CoursePack,
)
const chapters = gameChapters(packs)
const totalPoints = packs.reduce((sum, pack) => sum + pack.points.length, 0)

test('十三章归类：767 屏一分不剩、七本书都在、每章都有屏', () => {
  assert.equal(chapters.length, 13)
  assert.equal(chapters.reduce((sum, one) => sum + one.pointCount, 0), totalPoints)
  for (const one of chapters) assert.ok(one.pointCount > 0, `${one.topicId} 一屏都没归进来`)
  const books = new Set(chapters.flatMap((one) => one.bookIds))
  assert.equal(books.size, 7)
  assert.deepEqual(chapters.map((one) => one.topicId), TOPICS.map((one) => one.topicId))
  // 每章覆盖多本书，不是某一本的私章
  for (const one of chapters) assert.ok(one.bookIds.length >= 4, `${one.topicId} 只覆盖 ${one.bookIds.length} 本书`)
})

test('归类纯词面：空文本归绪论，词表里的章号能命中', () => {
  assert.equal(chapterOfPoint({ title: '', question: '', conclusion: '', params: [], figure: {} as never, readouts: [] } as never), 'ch01')
  const real = packs[0].points.find((one) => one.theory?.definition)
  assert.ok(real)
  assert.match(chapterOfPoint(real), /^ch\d\d$/)
})

test('每章一轮：6 题、三类齐全、答案自洽、解释与复现链接都在', () => {
  const kinds = new Set<string>()
  for (const chapter of chapters) {
    const round = gameRound(chapters, chapter.topicId)
    assert.equal(round.questions.length, GAME_ROUND_SIZE, `${chapter.topicId} 题数不对`)
    assert.equal(round.title, chapter.title)
    assert.deepEqual(round.bookIds, chapter.bookIds)
    for (const q of round.questions) {
      kinds.add(q.kind)
      assert.equal(q.chapter, chapter.topicId)
      assert.ok(q.prompt.length > 0)
      assert.ok(q.options.length >= 2)
      assert.ok(q.hint.length > 0)
      assert.match(q.href, /^#\/pack\?id=/)
      assert.ok(q.answer >= 0 && q.answer < q.options.length, '答案下标越界')
      assert.ok(judgeAnswer(q, q.answer), '正确答案判成对')
      assert.equal(judgeAnswer(q, (q.answer + 1) % q.options.length), false, '别的选项不能也算对')
      assert.equal(judgeAnswer(q, -1), false)
      assert.equal(judgeAnswer(q, 99), false)
      assert.equal(judgeAnswer(q, Number.NaN), false)
    }
    assert.deepEqual(
      round.questions.map((one) => one.kind).filter((k, i, arr) => arr.indexOf(k) === i),
      ['hit', 'judge', 'match'],
      `${chapter.topicId} 三类题没齐`,
    )
  }
  assert.deepEqual([...kinds].sort(), ['hit', 'judge', 'match'])
})

test('同章同 seed 出的题恒定，不同 seed 会换题；不存在的章返回空轮', () => {
  const a = gameRound(chapters, 'ch08', 42)
  const b = gameRound(chapters, 'ch08', 42)
  const c = gameRound(chapters, 'ch08', 43)
  assert.deepEqual(a.questions, b.questions)
  assert.notDeepEqual(a.questions, c.questions)
  const empty = gameRound(chapters, 'ch99')
  assert.deepEqual(empty.questions, [])
  assert.equal(empty.pointCount, 0)
})

test('判分连击计分与通关星级', () => {
  assert.deepEqual(scoreRound([]), { correct: 0, total: 0, score: 0, maxCombo: 0, cleared: false, stars: 0 })
  const perfect = scoreRound([true, true, true, true, true, true])
  assert.equal(perfect.score, 10 + 12 + 14 + 16 + 18 + 20)
  assert.equal(perfect.maxCombo, 6)
  assert.equal(perfect.cleared, true)
  assert.equal(perfect.stars, 3)
  const near = scoreRound([true, true, true, true, true, false])
  assert.equal(near.cleared, true)
  assert.equal(near.stars, 2)
  assert.equal(near.maxCombo, 5)
  const half = scoreRound([true, true, true, false, false, false])
  assert.equal(half.cleared, false)
  assert.equal(half.stars, 1)
  const none = scoreRound([false, false, false, false, false, false])
  assert.equal(none.stars, 0)
  assert.equal(none.score, 0)
})

const RUN: GameRun = { chapter: 'ch08', at: 1000, correct: 5, total: 6, score: 70, stars: 2 }

test('进度记录：坏 JSON 与坏字段一律滤掉，合法条目原样保留', () => {
  assert.equal(GAME_KEY, 'commlab.game.v1')
  assert.deepEqual(parseGameLog(null), [])
  assert.deepEqual(parseGameLog('not json'), [])
  assert.deepEqual(parseGameLog('{}'), [])
  const raw = JSON.stringify([
    RUN,
    { ...RUN, chapter: 'nope' },
    { ...RUN, at: -1 },
    { ...RUN, total: 0 },
    { ...RUN, correct: 9 },
    { ...RUN, stars: 9 },
  ])
  assert.deepEqual(parseGameLog(raw), [RUN])
  assert.deepEqual(parseGameLog(serializeGameLog([RUN])), [RUN])
})

test('追加超上限丢最旧，坏轮次不许写进记录', () => {
  let log: GameRun[] = []
  for (let i = 0; i < GAME_LIMIT + 5; i += 1) log = appendGameRun(log, { ...RUN, at: i + 1 })
  assert.equal(log.length, GAME_LIMIT)
  assert.equal(log[0].at, 6)
  const before = log.length
  assert.equal(appendGameRun(log, { ...RUN, chapter: 'bad' }).length, before)
})

test('汇总：轮数、通关章数、每章最好成绩、最近 5 轮新在前', () => {
  const log: GameRun[] = [
    { chapter: 'ch08', at: 100, correct: 6, total: 6, score: 90, stars: 3 },
    { chapter: 'ch08', at: 300, correct: 4, total: 6, score: 48, stars: 2 },
    { chapter: 'ch05', at: 200, correct: 2, total: 6, score: 22, stars: 0 },
    { chapter: 'ch01', at: 400, correct: 5, total: 6, score: 70, stars: 2 },
  ]
  const s = gameSummary(log)
  assert.equal(s.rounds, 4)
  assert.equal(s.cleared, 2)
  const ch08 = s.chapters.find((one) => one.chapter === 'ch08')
  assert.ok(ch08)
  assert.equal(ch08.runs, 2)
  assert.equal(ch08.bestScore, 90)
  assert.equal(ch08.bestStars, 3)
  assert.equal(ch08.cleared, true)
  assert.deepEqual(s.recent.map((one) => one.at), [400, 300, 200, 100])
})
