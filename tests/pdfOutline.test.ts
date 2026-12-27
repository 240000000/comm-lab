/**
 * PDF 目录解析的单测（只打纯函数，不碰 pdf.js 本体）。
 *
 * 四条底线：章级和节级要分清、两位数与双空格要认、文字层兜底扫不到就是空数组、
 * 对不上主题就是 null——不许猜，也不许抛。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  chapterEntriesFromOutline,
  chaptersFromTextLayer,
  chaptersFromTextLines,
  chapterNumberOf,
  MIN_TEXT_CHARS,
  parsePdfOutline,
  PdfOutlineError,
  scanTextLayer,
  TEXT_SCAN_PAGES,
  isChapterTitle,
  hasChapterEntries,
  sectionEntriesFromOutline,
  toBook,
} from '../src/course/pdfOutline.ts'
import { attachTextLayer } from '../src/course/chapterBody.ts'
import { bookFromSections } from '../src/course/shelf.ts'

test('书签树里只挑章级：两位数第10章要认，4.3 与 13.2.1 这类节级要滤掉', () => {
  const tree = [
    {
      title: '目录',
      items: [
        { title: '第1章  绪论', items: [{ title: '1.1 通信系统的组成' }] },
        { title: '第10章　信源编码', items: [{ title: '10.3 量化' }] },
        { title: '4.3 恒参信道' },
        { title: '13.2.1 载波同步的方法' },
        { title: 'Chapter 12  Orthogonal codes' },
      ],
    },
  ]
  const entries = chapterEntriesFromOutline(tree)
  assert.deepEqual(
    entries.map((entry) => entry.rawTitle),
    ['第1章  绪论', '第10章　信源编码', 'Chapter 12  Orthogonal codes'],
  )
  // 章级条目一律不在这里解页码，页码留给拿得到 doc 的那一层。
  for (const entry of entries) assert.equal(entry.page, null)

  assert.equal(isChapterTitle('4.3 恒参信道'), false)
  assert.equal(isChapterTitle('13.2.1 载波同步的方法'), false)
  assert.equal(isChapterTitle('Chapter 12  Orthogonal codes'), true)
})

test('章号与章名之间允许空格，两位数和中文数字都要读对', () => {
  assert.equal(chapterNumberOf('第10章  信源编码'), 10)
  assert.equal(chapterNumberOf('第 5 章　模拟调制系统'), 5)
  assert.equal(chapterNumberOf('第十章 同步原理'), 10)
  assert.equal(chapterNumberOf('Chapter 12  Orthogonal codes'), 12)
  assert.equal(chapterNumberOf('4.3 恒参信道'), null)
  assert.equal(chapterNumberOf('13.2.1 载波同步的方法'), null)
  assert.equal(chapterNumberOf('这部分不是章'), null)
})

test('书签不可用时退到文字层：混了噪声行也只捞出那三章', () => {
  const lines = [
    '本书目录',
    '第2章  确知信号',
    '2.1 信号的分类',
    '第8章  新型数字带通调制技术',
    'Chapter 12  Orthogonal codes',
    '随便一行噪声',
    '第2章  确知信号',
  ]
  const entries = chaptersFromTextLines(lines)
  assert.deepEqual(
    entries.map((entry) => entry.rawTitle),
    ['第2章  确知信号', '第8章  新型数字带通调制技术', 'Chapter 12  Orthogonal codes'],
  )
})

test('对不上主题就留 null，不猜也不抛', () => {
  const book = toBook([
    { rawTitle: '第3章  随机过程', page: 51 },
    { rawTitle: '第99章  宇宙通信概论', page: null },
  ])
  assert.equal(book.chapters[0].no, 3)
  assert.equal(book.chapters[0].topicId, '3')
  assert.equal(book.chapters[0].page, 51)
  assert.equal(book.chapters[1].no, 99)
  assert.equal(book.chapters[1].topicId, null)
  assert.equal(book.chapters[1].page, null)
})

test('页码读不出来时按 null 传下去，不抛异常', () => {
  const book = toBook([{ rawTitle: 'Chapter 7  数字带通传输系统', page: null }])
  assert.equal(book.chapters.length, 1)
  assert.equal(book.chapters[0].page, null)
  assert.equal(book.chapters[0].topicId, '7')
})

test('空输入返回空数组', () => {
  assert.deepEqual(chapterEntriesFromOutline(null), [])
  assert.deepEqual(chapterEntriesFromOutline([]), [])
  assert.deepEqual(chaptersFromTextLines([]), [])
  assert.deepEqual(toBook([]).chapters, [])
  assert.deepEqual(chapterEntriesFromOutline(undefined), [])
})

/** 假 doc：只暴露 scanTextLayer 用到的那点东西。 */
function fakeDoc(pages: string[], numPages = pages.length) {
  const calls: number[] = []
  return {
    calls,
    doc: {
      numPages,
      getPage: async (pageNumber: number) => {
        calls.push(pageNumber)
        return {
          getTextContent: async () => ({
            items: (pages[pageNumber - 1] ?? '').split('').map((str) => ({ str })),
          }),
        }
      },
    },
  }
}

test('文字层兜底：真翻 40 页、页页拼行、从里面抓到三章', async () => {
  const pages: string[] = []
  for (let page = 1; page <= 120; page += 1) pages.push(`第 ${page} 页的正文，这里没有章名`)
  pages[2] = '第2章  确知信号'
  pages[10] = '第8章  新型数字带通调制技术'
  pages[39] = 'Chapter 12  Orthogonal codes'
  const { doc, calls } = fakeDoc(pages)
  const result = await scanTextLayer(doc as never)
  // 只翻前 40 页：整本 120 页也只读 40 次，且一页不落。
  assert.equal(TEXT_SCAN_PAGES, 40)
  assert.equal(calls.length, 40)
  assert.deepEqual(calls, Array.from({ length: 40 }, (_, index) => index + 1))
  assert.equal(result.lines.length, 40)
  assert.deepEqual(
    chaptersFromTextLayer(result).map((entry) => entry.rawTitle),
    ['第2章  确知信号', '第8章  新型数字带通调制技术', 'Chapter 12  Orthogonal codes'],
  )
})

test('文字层抠出来的字符不到 50 个，就当扫描件返回空数组', async () => {
  const { doc } = fakeDoc(['摘要', '第2章  确知信号'])
  const result = await scanTextLayer(doc as never)
  assert.ok(result.chars < MIN_TEXT_CHARS)
  assert.equal(MIN_TEXT_CHARS, 50)
  assert.deepEqual(chaptersFromTextLayer(result), [])
  // 字符够的同一批行仍然要出章名，阈值不是一刀切死。
  assert.deepEqual(
    chaptersFromTextLayer({ lines: ['第2章  确知信号' + '正'.repeat(60)], chars: 60 }).map((e) => e.rawTitle),
    ['第2章  确知信号' + '正'.repeat(60)],
  )
})

test('加密的 PDF 给一句人话，不把 PasswordException 弹出去', async () => {
  const encrypted = Object.assign(new Error('no password given'), { name: 'PasswordException' })
  const loadPdfjs = async () => ({
    getDocument: () => ({ promise: Promise.reject(encrypted), destroy: async () => undefined }),
  })
  await assert.rejects(
    () => parsePdfOutline(new ArrayBuffer(8), loadPdfjs as never),
    (error: unknown) => {
      assert.ok(error instanceof PdfOutlineError)
      assert.match((error as Error).message, /加了密码/)
      return true
    },
  )
})

// 《数字电子技术基础》(侯建军) 这类书：354 条平铺书签，标题只是印刷页码「1」「2」……，
// 一条「第N章」都没有。条数多不等于有目录，书架不该因此多出一本 0 章的书。
test('平铺页码书签不算目录：hasChapterEntries 只认章级条目', () => {
  const pageBookmarks = Array.from({ length: 354 }, (_, index) => ({
    rawTitle: `${index + 1}\u0000`,
    page: index + 9,
    depth: 2 as const,
    chapterNo: null,
  }))
  assert.equal(hasChapterEntries(pageBookmarks), false)
  assert.equal(hasChapterEntries([]), false)
  assert.equal(
    hasChapterEntries([...pageBookmarks, { rawTitle: '第1章 数制和码制', page: 9, depth: 0, chapterNo: 1 }]),
    true,
  )
  // 文字层兜底抠出来的条目不带 depth，按章处理。
  assert.equal(hasChapterEntries([{ rawTitle: '第2章  确知信号' }]), true)
})

test('书签标题尾上的 \\0 要剔掉，不带进章名比对与界面', () => {
  const tree = [
    { title: '第1章  绪论\u0000', items: [{ title: '1.1 通信系统的组成\u0000' }] },
  ]
  assert.deepEqual(
    sectionEntriesFromOutline(tree).map((entry) => entry.rawTitle),
    ['第1章  绪论', '1.1 通信系统的组成'],
  )
})

test('书签只有页码时退到文字层，不把几百条页码当目录', async () => {
  const pages: string[] = Array.from({ length: 60 }, () => '')
  pages[0] = '目录' + '文'.repeat(80)
  pages[5] = '第2章  确知信号'
  pages[10] = '第8章  新型数字带通调制技术'
  // 顶层平铺、标题只有页码，且带 UTF-16 书签常见的尾 \0。
  const tree = Array.from({ length: 354 }, (_, index) => ({ title: `${index + 1}\u0000`, dest: null }))
  const doc = {
    numPages: pages.length,
    getOutline: async () => tree,
    getDestination: async () => null,
    getPageIndex: async () => 0,
    getPage: async (pageNumber: number) => ({
      getTextContent: async () => ({
        items: (pages[pageNumber - 1] ?? '').split('').map((str) => ({ str })),
      }),
    }),
  }
  const loadPdfjs = async () => ({
    getDocument: () => ({ promise: Promise.resolve(doc), destroy: async () => undefined }),
  })
  const entries = await parsePdfOutline(new ArrayBuffer(8), loadPdfjs as never)
  assert.deepEqual(entries.map((entry) => entry.rawTitle), [
    '第2章  确知信号',
    '第8章  新型数字带通调制技术',
  ])
})

test('坏文件同样翻成人话，不透出 TypeError', async () => {
  const broken = new TypeError('Invalid PDF structure')
  const loadPdfjs = async () => ({
    getDocument: () => ({ promise: Promise.reject(broken), destroy: async () => undefined }),
  })
  await assert.rejects(
    () => parsePdfOutline(new ArrayBuffer(8), loadPdfjs as never),
    (error: unknown) => {
      assert.ok(error instanceof PdfOutlineError)
      assert.match((error as Error).message, /读不动/)
      return true
    },
  )
})

test('无书签的 OCR 教材按 hasEOL 逐行抓正文章标题：跳过目录点线，去掉页眉页码前缀', async () => {
  const pages: string[][] = [
    ['目 录', '第一章  函数与极限 . . . . . . 1', '第二章  导数与微分 20'],
    ['第一章  函数与极限', '第一节  映射与函数'],
    ['12 第一章  函数与极限', '第一节  映射与函数'],
    ['第二章  导数与微分', '第一节  导数概念'],
    ['12 第七章  微分方程', '第一节  微分方程的基本概念'],
  ]
  const doc = {
    numPages: pages.length,
    getOutline: async () => null,
    getDestination: async () => null,
    getPageIndex: async () => 0,
    getPage: async (pageNumber: number) => ({
      getTextContent: async () => ({
        items: pages[pageNumber - 1].flatMap((line) => {
          const chars = line.split('').map((str) => ({ str }))
          const last = chars.pop()!
          return [...chars, { ...last, hasEOL: true }]
        }),
      }),
    }),
  }
  const loadPdfjs = async () => ({
    getDocument: () => ({ promise: Promise.resolve(doc), destroy: async () => undefined }),
  })
  const entries = await parsePdfOutline(new ArrayBuffer(8), loadPdfjs as never)
  assert.deepEqual(
    entries.map((entry) => [entry.rawTitle, entry.page]),
    [
      ['第一章  函数与极限', 2],
      ['第二章  导数与微分', 4],
      ['第七章  微分方程', 5],
    ],
  )
})

test('文字层兜底要等逐页扫描跑完再销毁 loadingTask', async () => {
  let destroyed = false
  const doc = {
    numPages: 1,
    getOutline: async () => null,
    getPage: async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
      if (destroyed) throw new Error('Transport destroyed')
      return {
        getTextContent: async () => ({
          items: '第一章 绪论'.split('').map((str) => ({ str })),
        }),
      }
    },
  }
  const loadPdfjs = async () => ({
    getDocument: () => ({
      promise: Promise.resolve(doc),
      destroy: async () => {
        destroyed = true
      },
    }),
  })
  const entries = await parsePdfOutline(new ArrayBuffer(8), loadPdfjs as never)
  assert.deepEqual(
    entries.map((entry) => [entry.rawTitle, entry.page]),
    [['第一章 绪论', 1]],
  )
})

test('无书签文字层认出的章带章号，每章正文只切自己的页', async () => {
  const pages = [
    ['第一章 函数与极限', '函数页甲'.repeat(20)],
    ['第二章 导数与微分', '导数页乙'.repeat(20)],
    ['第三章 微分中值定理', '中值页丙'.repeat(20)],
  ]
  const doc = {
    numPages: pages.length,
    getOutline: async () => null,
    getDestination: async () => null,
    getPageIndex: async () => 0,
    getPage: async (pageNumber: number) => ({
      getTextContent: async () => ({
        items: pages[pageNumber - 1].flatMap((line) => {
          const chars = line.split('').map((str) => ({ str }))
          const last = chars.pop()!
          return [...chars, { ...last, hasEOL: true }]
        }),
      }),
    }),
  }
  const loadPdfjs = async () => ({
    getDocument: () => ({ promise: Promise.resolve(doc), destroy: async () => undefined }),
  })
  const entries = await parsePdfOutline(new ArrayBuffer(8), loadPdfjs as never)
  assert.deepEqual(entries.map((entry) => [entry.chapterNo, entry.depth]), [
    [1, 0],
    [2, 0],
    [3, 0],
  ])
  const book = attachTextLayer(
    bookFromSections('测试教材', entries, 'test-book'),
    pages.map((lines) => lines.join('\n')),
  )
  assert.deepEqual(book.chapters.map((chapter) => chapter.no), [1, 2, 3])
  assert.match(book.chapters[0].body?.text ?? '', /函数页甲/)
  assert.match(book.chapters[1].body?.text ?? '', /导数页乙/)
  assert.match(book.chapters[2].body?.text ?? '', /中值页丙/)
})
