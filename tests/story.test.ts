/**
 * 分支叙事的覆盖清单：13 章各有独立场景与出场人物，抉择按三种资源交换形态排布，
 * 倾向决定三种结局。只验结构不变量与可复现性，不把生成的文案写死成快照。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { chapterBeat, chapterChoices, choiceEffectText, ENDINGS, endingOf, epilogueLines, interlude, resolveChoice, beatHeroHint, beatLine } from '../src/course/story.ts'
import { HEROES } from '../src/course/heroes.ts'
import { TOPICS } from '../src/course/concepts.ts'
import { chapterLore, enemyBandOf, TOWER_CLASSES } from '../src/course/lore.ts'

test('13 章各有独立场景、旁白、出场守望者与本章提示', () => {
  const scenes = new Set<string>()
  const narrations = new Set<string>()
  for (const topic of TOPICS) {
    const beat = chapterBeat(topic.topicId)
    assert.equal(beat.topicId, topic.topicId)
    assert.equal(beat.chapterTitle, topic.title)
    assert.equal(beat.dominant, chapterLore(topic.topicId).dominant)
    assert.ok(beat.scene.length >= 8 && beat.narration.length >= 20, `${topic.topicId} 场景太薄`)
    assert.ok(HEROES.some((one) => one.id === beat.heroId), `${topic.topicId} 出场人物不存在`)
    assert.equal(beat.heroName, HEROES.find((one) => one.id === beat.heroId)?.name)
    assert.ok(beat.line.length >= 10)
    scenes.add(beat.scene)
    narrations.add(beat.narration)
    assert.ok(beatHeroHint(topic.topicId).includes(enemyBandOf(beat.dominant).name))
    assert.ok(beatLine(topic.topicId).includes(beat.heroName))
  }
  assert.equal(scenes.size, 13, '13 章不能是同一段场景换章号')
  assert.equal(narrations.size, 13)
})

test('每章三选项：+/++-/?? 三类资源交换齐全、id 唯一、同 seed 可复现', () => {
  for (const topic of TOPICS) {
    const choices = chapterChoices(topic.topicId)
    assert.equal(choices.length, 3)
    assert.equal(new Set(choices.map((one) => one.id)).size, 3)
    assert.ok(choices.some((one) => one.kind === '+'), `${topic.topicId} 没有无代价选项`)
    assert.ok(choices.some((one) => one.kind === '++-'), `${topic.topicId} 没有带代价的大收益`)
    for (const one of choices) {
      assert.ok(one.text.length >= 8 && one.cost.length >= 4 && one.reply.length >= 4)
      assert.ok(Object.keys(one.effect).length >= 1, '抉择不能没有效果')
      assert.ok(one.affinity >= -1 && one.affinity <= 1)
    }
    assert.deepEqual(chapterChoices(topic.topicId), choices)
    assert.deepEqual(chapterBeat(topic.topicId).choices, choices)
  }
  // 不同 seed 的选项序列要能变，保证「下一局不一样」
  const anyChapter = TOPICS[7].topicId
  const ids = new Set<string>()
  for (let seed = 0; seed < 20; seed += 1) ids.add(chapterChoices(anyChapter, seed).map((one) => one.id).join('|'))
  assert.ok(ids.size > 1)
})

test('抉择落定：只认本章选项，效果与倾向逐字对应', () => {
  for (const topic of TOPICS) {
    const beat = chapterBeat(topic.topicId)
    assert.equal(resolveChoice(beat, '不存在的选项'), null)
    const other = chapterBeat(TOPICS[(TOPICS.findIndex((one) => one.topicId === topic.topicId) + 5) % TOPICS.length].topicId)
    assert.equal(resolveChoice(beat, other.choices[0].id), null, '别章的选项不能混进本章')
    for (const choice of beat.choices) {
      const got = resolveChoice(beat, choice.id)
      assert.ok(got)
      assert.deepEqual(got!.effect, choice.effect)
      assert.equal(got!.affinity, choice.affinity)
      assert.equal(got!.reply, choice.reply)
    }
  }
  // 六类模板的负面代价确实存在：封塔、敌方变凶、透支相干度
  const all = TOPICS.flatMap((one) => chapterChoices(one.topicId))
  assert.ok(all.some((one) => one.effect.bannedTower && TOWER_CLASSES.some((t) => t.id === one.effect.bannedTower)))
  assert.ok(all.some((one) => (one.effect.enemyScale ?? 1) > 1))
  assert.ok(all.some((one) => (one.effect.core ?? 0) < 0))
  assert.ok(all.some((one) => (one.effect.extraQuiz ?? 0) > 0))
})

test('三种结局由倾向决定，尾声带出场人物与逐字确定', () => {
  assert.equal(ENDINGS.length, 3)
  assert.equal(new Set(ENDINGS.map((one) => one.id)).size, 3)
  assert.equal(endingOf(9).id, 'coherence')
  assert.equal(endingOf(5).id, 'coherence')
  assert.equal(endingOf(0).id, 'balance')
  assert.equal(endingOf(-5).id, 'entropy')
  assert.equal(endingOf(-99).id, 'entropy')
  for (const ending of ENDINGS) {
    assert.ok(ending.name && ending.epigraph && ending.hint && ending.glyph)
    assert.ok(ending.lines.length >= 3, '结局不能只有一句')
    const lines = epilogueLines(ending, ['signals', 'comm', 'image'])
    assert.ok(lines.length >= ending.lines.length + 2)
    assert.ok(lines.some((one) => one.who === '岑时'), '尾声要让主将开口')
    assert.deepEqual(epilogueLines(ending, ['signals']), epilogueLines(ending, ['signals']))
  }
})

test('章间过场确定性且带出场人物', () => {
  const one = interlude('ch01', 'ch02')
  assert.deepEqual(one, interlude('ch01', 'ch02'))
  assert.ok(one.title && one.text.length >= 10)
  assert.ok(HEROES.some((hero) => hero.id === one.heroId))
  assert.notEqual(interlude('ch01', 'ch02'), interlude('ch07', 'ch08'))
})


test('R714 抉择代价与效果透明：封的是哪类塔、敌方更凶、每波额度都写在明面上', () => {
  for (const topic of TOPICS) {
    for (const choice of chapterChoices(topic.topicId)) {
      const eff = choice.effect
      const text = choiceEffectText(eff)
      assert.ok(text.length >= 2, `${choice.id} 缺实际效果摘要`)
      if (eff.bannedTower) {
        const short = TOWER_CLASSES.find((one) => one.id === eff.bannedTower)!.short
        assert.ok(choice.cost.includes(short), `${choice.id} 的代价文案没写清封的是「${short}」塔`)
        assert.ok(text.includes('禁用'), '实际效果摘要要写出禁用')
      }
      if ((eff.enemyScale ?? 1) > 1) assert.ok(choice.cost.includes('敌方'), `${choice.id} 敌方变凶没写进代价`)
      if (eff.extraQuiz) assert.ok(choice.cost.includes('每波'), `${choice.id} 「多一次检定」应写清是每波答对额度 +1`)
      if (eff.skillCdScale && eff.skillCdScale !== 1) assert.ok(choice.cost.includes('冷却'), `${choice.id} 冷却变化没写进代价`)
      if (eff.towerBonus && choice.kind === '++-') assert.ok(choice.cost.includes('%'), `${choice.id} 增伤幅度没写进代价`)
    }
  }
  assert.equal(choiceEffectText({ bandwidth: 14, bannedTower: 'amp' }), '带宽 +14 · 本章禁用「放大 · 直伤」')
  assert.ok(choiceEffectText({ enemyScale: 1.08, extraQuiz: 1, skillCdScale: 0.5 }).includes('×1.08'))
  assert.ok(choiceEffectText({ energy: 10, core: -6, tower: 'amp', towerBonus: 0.2 }).includes('放大塔伤害 +20%'))
})
