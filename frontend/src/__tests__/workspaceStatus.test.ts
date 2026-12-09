import { describe, expect, it } from 'vitest'
import {
  describeDraftGate,
  describeOutlineReadiness,
  readinessFor,
  summarizeChapters,
  type OutlineReadinessTextInput,
} from '@/lib/workspaceStatus'
import type { Chapter } from '@/stores/projectStore'

function chapter(patch: Partial<Chapter> = {}): Chapter {
  return {
    id: 'c1', volumeId: 'v1', title: '章', chapterIdx: 1,
    contentText: '', wordCount: 0, status: 'draft', ...patch,
  }
}

describe('summarizeChapters', () => {
  it('空列表全部为 0', () => {
    expect(summarizeChapters([])).toEqual({ completed: 0, review: 0, draft: 0, totalWords: 0, withOutlines: 0 })
  })

  it('按状态分别计数,generating 不计入任何一类', () => {
    const result = summarizeChapters([
      chapter({ status: 'completed' }),
      chapter({ status: 'completed' }),
      chapter({ status: 'needs_review' }),
      chapter({ status: 'draft' }),
      chapter({ status: 'generating' }),
    ])
    expect(result).toMatchObject({ completed: 2, review: 1, draft: 1 })
  })

  it('字数优先取后端字段 word_count,缺失时回退到 wordCount', () => {
    const result = summarizeChapters([
      chapter({ word_count: 2000, wordCount: 1 }),
      chapter({ wordCount: 300 }),
      chapter({ word_count: 0, wordCount: 999 }),
    ])
    expect(result.totalWords).toBe(2300)
  })

  it('word_count 为 null 时回退到 wordCount', () => {
    // 后端可能返回 null,而 Chapter 类型里 word_count 是 number | undefined,所以经 unknown 断言。
    const row = { ...chapter({ wordCount: 500 }), word_count: null } as unknown as Chapter
    expect(summarizeChapters([row]).totalWords).toBe(500)
  })

  it('有 outline_json 的章计入细纲数,空对象也算已有', () => {
    const result = summarizeChapters([
      chapter({ outline_json: { 摘要: '甲' } }),
      chapter({ outline_json: {} }),
      chapter(),
    ])
    expect(result.withOutlines).toBe(2)
  })
})

describe('describeOutlineReadiness', () => {
  const base: OutlineReadinessTextInput = {
    hasSelectedChapter: true, loading: false, ready: true,
    draftCanGenerate: true, hasContent: false, contentChars: 0,
  }

  it('没选章节时提示先选章,优先于其他所有状态', () => {
    expect(describeOutlineReadiness({ ...base, hasSelectedChapter: false, loading: true }))
      .toBe('先选中一章，再看这章的链路状态。')
  })

  it('正在读取链路时提示检查中,优先于就绪与否', () => {
    expect(describeOutlineReadiness({ ...base, loading: true, ready: false })).toBe('正在检查大纲链路...')
  })

  it('链路未就绪时优先用后端给的阻塞原因', () => {
    expect(describeOutlineReadiness({ ...base, ready: false, blockMessage: '缺少本卷大纲' })).toBe('缺少本卷大纲')
  })

  it('链路未就绪且没有阻塞原因时给兜底文案(空串也走兜底)', () => {
    expect(describeOutlineReadiness({ ...base, ready: false })).toBe('大纲链路未完成。')
    expect(describeOutlineReadiness({ ...base, ready: false, blockMessage: '' })).toBe('大纲链路未完成。')
    expect(describeOutlineReadiness({ ...base, ready: false, blockMessage: null })).toBe('大纲链路未完成。')
  })

  it('链路未就绪时,草稿不可生成不会盖掉阻塞原因', () => {
    expect(describeOutlineReadiness({ ...base, ready: false, draftCanGenerate: false, blockMessage: '缺少本章大纲' }))
      .toBe('缺少本章大纲')
  })

  it('链路完整但草稿不可生成(未保存或会话缺失)时提示先保存', () => {
    expect(describeOutlineReadiness({ ...base, draftCanGenerate: false, hasContent: true, contentChars: 80 }))
      .toBe('链路完整，请先保存或核对当前稿件。')
  })

  it('已有正文时提示重新生成会覆盖,并带千分位字数', () => {
    const chars = 1234
    expect(describeOutlineReadiness({ ...base, hasContent: true, contentChars: chars }))
      .toBe(`本章已有正文（${chars.toLocaleString()} 字）。大纲链路完整，可在下方重新生成（将覆盖当前内容）。`)
  })

  it('链路完整且无正文时可直接生成', () => {
    expect(describeOutlineReadiness(base)).toBe('链路完整，可生成正文。')
  })
})

describe('describeDraftGate', () => {
  it('没选章节时为灰色,优先于待复核数量', () => {
    expect(describeDraftGate({ hasSelectedChapter: false, reviewChapters: 5, canonReady: true }))
      .toEqual({ tone: 'gray', text: '未选章节' })
  })

  it('有待复核章节时为红色并写出章数,优先于大纲是否齐备', () => {
    expect(describeDraftGate({ hasSelectedChapter: true, reviewChapters: 3, canonReady: true }))
      .toEqual({ tone: 'red', text: '3 章需复核' })
  })

  it('无待复核且三层大纲齐备时为绿色', () => {
    expect(describeDraftGate({ hasSelectedChapter: true, reviewChapters: 0, canonReady: true }))
      .toEqual({ tone: 'green', text: '可进入正式生成' })
  })

  it('无待复核但大纲不齐时为琥珀色', () => {
    expect(describeDraftGate({ hasSelectedChapter: true, reviewChapters: 0, canonReady: false }))
      .toEqual({ tone: 'amber', text: '大纲链路未齐' })
  })
})

describe('readinessFor', () => {
  const report = { project_id: 'p1', chapter_id: 'c1', ready: true }

  it('项目和章节都匹配时原样返回同一个报告对象', () => {
    expect(readinessFor(report, 'p1', 'c1')).toBe(report)
  })

  it('项目不同时视为不存在', () => {
    expect(readinessFor(report, 'p2', 'c1')).toBeNull()
  })

  it('章节不同(切章后的旧报告)时视为不存在', () => {
    expect(readinessFor(report, 'p1', 'c2')).toBeNull()
  })

  it('没有报告时返回 null', () => {
    expect(readinessFor(null, 'p1', 'c1')).toBeNull()
  })

  it('当前项目尚未加载(undefined)时不会误匹配', () => {
    expect(readinessFor(report, undefined, 'c1')).toBeNull()
  })

  it('没选章节(null)时只匹配 chapter_id 为 null 的报告', () => {
    const projectLevel = { project_id: 'p1', chapter_id: null, ready: true }
    expect(readinessFor(projectLevel, 'p1', null)).toBe(projectLevel)
    expect(readinessFor(report, 'p1', null)).toBeNull()
  })
})
