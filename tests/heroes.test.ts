/**
 * 七位守望者的覆盖清单：形象、天赋、羁绊、编队加成、台词与立绘都要能被单测钉住。
 *
 * 主流策略游戏的角色层最怕「有名字没机制」或「有机制没形象」，这里两边都验：
 * 立绘是 ComfyUI 生成的位图（public/heroes/），SVG 是缺资源时的降级；天赋与羁绊
 * 是纯函数算出来的真实数值。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import {
  DEFAULT_TEAM, HEROES, heroImage, heroLine, heroOf, heroPortraitSvg, portraitUri, teamBonus,
} from '../src/course/heroes.ts'
import { FACTIONS, TOWER_CLASSES } from '../src/course/lore.ts'

const packIndex = JSON.parse(readFileSync(new URL('../public/content/index.json', import.meta.url), 'utf8'))

test('七位守望者对应七本内容包：姓名、称号、性格、小传、天赋、专属技、羁绊齐全', () => {
  assert.equal(HEROES.length, 7)
  assert.equal(packIndex.packs.length, 8)
  const factionIds = new Set<string>(FACTIONS.map((one: { id: string }) => one.id))
  for (const hero of HEROES) assert.ok(new Set(packIndex.packs.map((one: { id: string }) => one.id)).has(hero.faction), `${hero.name} 的学派不在清单里`)
  for (const hero of HEROES) {
    assert.ok(factionIds.has(hero.faction), `${hero.name} 的学派不在清单里`)
    assert.ok(hero.name.length >= 2 && hero.title.length >= 3, `${hero.name} 缺人物名或称号`)
    assert.ok(hero.persona.length >= 12 && hero.quote.length >= 6, `${hero.name} 缺性格或口头禅`)
    assert.ok(hero.bio.length >= 2 && hero.bio.every((line) => line.length >= 10), `${hero.name} 小传太薄`)
    assert.ok(hero.passive.name && hero.passive.desc, `${hero.name} 缺被动天赋`)
    assert.ok(hero.skill.name && hero.skill.desc && hero.skill.cost > 0 && hero.skill.cooldown > 0)
    assert.ok(hero.bonds.length >= 2, `${hero.name} 缺羁绊`)
    for (const bond of hero.bonds) assert.ok(HEROES.some((one) => one.id === bond), `${hero.name} 的羁绊 ${bond} 不是真实人物`)
  }
  // 七种专属技互不重样，覆盖七种战术效果
  assert.equal(new Set(HEROES.map((one) => one.skill.effect)).size, 7)
  assert.equal(new Set(HEROES.map((one) => one.passive.id)).size, 7)
})

test('立绘：程序化 SVG 带姓名/称号/学派符号与渐变，不引用任何外部资源', () => {
  for (const hero of HEROES) {
    const svg = heroPortraitSvg(hero)
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
    assert.match(svg, /role="img"/)
    assert.ok(svg.includes(hero.name) && svg.includes(hero.title), `${hero.name} 立绘没有名牌`)
    assert.ok(svg.includes(hero.glyph) && svg.includes(hero.color) && svg.includes(hero.shade))
    assert.match(svg, /<linearGradient/)
    assert.match(svg, /<\/svg>$/)
    assert.ok(!/(https?:\/\/|href=|src=)/.test(svg.replace('xmlns="http://www.w3.org/2000/svg"', '')), '立绘里不该有外链')
    assert.ok(portraitUri(hero).startsWith('data:image/svg+xml;charset=utf-8,'))
    assert.ok(heroPortraitSvg(hero, 64).includes('width="64"'))
  }
  // 数据 URI 解码回来还是完整 SVG
  const decoded = decodeURIComponent(portraitUri(HEROES[0]).split(',')[1])
  assert.match(decoded, /<\/svg>$/)
})

test('编队加成：主将全额、辅佐六折、羁绊给额外一层，默认队自带羁绊', () => {
  const base = teamBonus(DEFAULT_TEAM)
  assert.equal(base.lead.id, DEFAULT_TEAM[0])
  assert.equal(base.members.length, 3)
  assert.equal(base.skill.id, heroOf(DEFAULT_TEAM[0]).skill.id)
  assert.ok(base.bonds.length >= 1, '默认编队应当自带一对羁绊，第一次进游戏就能看见')
  assert.ok(base.startBandwidth > 0 && base.startEnergy >= 0)
  assert.ok(base.coreMax > 0)
  // 只带主将时天赋按全额，带上同一个辅佐后该辅佐的加成按 0.6 叠加
  const solo = teamBonus(['comm'])
  const withSupport = teamBonus(['comm', 'dsp'])
  assert.ok(withSupport.startBandwidth > solo.startBandwidth)
  assert.ok((withSupport.damage.filter ?? 0) >= (solo.damage.filter ?? 0))
  // 羁绊对数去重：a×b 与 b×a 只算一对
  const pairs = new Set(base.bonds.map((one) => [one.a, one.b].sort().join('|')))
  assert.equal(pairs.size, base.bonds.length)
  // 六类塔的天赋加成都在合法塔类里
  for (const key of Object.keys(base.damage)) assert.ok(TOWER_CLASSES.some((one) => one.id === key))
})

test('台词：同人物同场合逐字确定，不同场合能读出不同声音', () => {
  for (const hero of HEROES) {
    assert.equal(heroLine(hero.id, 'greet'), heroLine(hero.id, 'greet'))
    assert.ok(heroLine(hero.id, 'greet').length >= 4)
    assert.equal(heroLine(hero.id, 'bond'), hero.bondLine)
  }
  assert.notEqual(heroLine('signals', 'greet'), heroLine('signals', 'battle'))
  assert.equal(heroOf('不存在的守望者').id, HEROES[0].id)
})

test('R692 位图立绘：七位守望者各有方头像与竖版大图，路径带 BASE_URL 且文件真的在', () => {
  for (const hero of HEROES) {
    const face = heroImage(hero)
    const full = heroImage(hero, true)
    assert.match(face, /^(\/|\/comm\/)heroes\//i, `${hero.name} 头像路径不对：${face}`)
    assert.match(full, /-full\.webp$/i, `${hero.name} 大图路径不对：${full}`)
    // 去掉 BASE_URL 前缀后在 public/ 里找真文件
    const rel = face.replace(/^.*?\/heroes\//, 'heroes/')
    const relFull = full.replace(/^.*?\/heroes\//, 'heroes/')
    assert.ok(existsSync(new URL(`../public/${rel}`, import.meta.url)), `${rel} 不存在`)
    assert.ok(existsSync(new URL(`../public/${relFull}`, import.meta.url)), `${relFull} 不存在`)
  }
  // SVG 降级仍在：位图挂了也能用 data URI 顶上，不是二选一。
  assert.ok(portraitUri(HEROES[0]).startsWith('data:image/svg+xml;charset=utf-8,'))
  assert.equal(new Set(HEROES.map((one) => heroImage(one))).size, HEROES.length, '七人的头像不能重名')
})
