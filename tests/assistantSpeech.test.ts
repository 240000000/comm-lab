import { test } from 'node:test'
import assert from 'node:assert/strict'

import { pickVoice, speechSupported } from '../src/course/assistantSpeech.ts'

test('优先挑简体中文的嗓子', () => {
  const voices = [
    { lang: 'en-US', name: 'Zira' },
    { lang: 'zh-TW', name: 'HsiaoChen' },
    { lang: 'zh-CN', name: 'Xiaoxiao' },
  ]
  assert.equal(pickVoice(voices)?.name, 'Xiaoxiao')
})

test('同一批嗓子里，优先挑年轻一点的', () => {
  const voices = [
    { lang: 'zh-CN', name: 'Microsoft Huihui' },
    { lang: 'zh-CN', name: 'Microsoft Yaoyao' },
  ]
  assert.equal(pickVoice(voices)?.name, 'Microsoft Yaoyao')
})

test('只有繁体也要，别退成英文腔', () => {
  const voices = [
    { lang: 'en-GB', name: 'Libby' },
    { lang: 'zh_TW', name: 'HsiaoChen' },
  ]
  assert.equal(pickVoice(voices)?.name, 'HsiaoChen')
})

test('一个中文嗓都没有就返回 null，交给上层只做口型', () => {
  assert.equal(pickVoice([{ lang: 'en-US', name: 'Zira' }]), null)
  assert.equal(pickVoice([]), null)
})

test('node 里没有 speechSynthesis，能力探测必须老实返回 false', () => {
  assert.equal(speechSupported(), false)
})
