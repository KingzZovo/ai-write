import { describe, expect, it } from 'vitest'
import { resolveOutlineView, type OutlineViewContext } from '@/lib/outlineViewTarget'
import type { Chapter, Volume } from '@/stores/projectStore'

function chapter(patch: Partial<Chapter> = {}): Chapter {
  return {
    id: 'c1', volumeId: 'v1', title: '第一章', chapterIdx: 1,
    contentText: '', wordCount: 0, status: 'draft', ...patch,
  }
}

function volume(patch: Partial<Volume> = {}): Volume {
  return { id: 'v1', projectId: 'p1', title: '第一卷', volumeIdx: 1, ...patch }
}

function context(patch: Partial<OutlineViewContext> = {}): OutlineViewContext {
  return {
    projectId: 'p1', chapters: [], volumes: [], selectedChapterId: null,
    bookOutlineId: null, bookOutlineData: null, volumeOutlineIds: {}, volumeOutlines: {}, ...patch,
  }
}

describe('resolveOutlineView 通用', () => {
  it('未知层级不打开任何大纲', () => {
    expect(resolveOutlineView('arc', context({ bookOutlineId: 'b1' }))).toEqual({ kind: 'none' })
  })
})

describe('resolveOutlineView 全书大纲', () => {
  it('没有书纲时不打开', () => {
    expect(resolveOutlineView('book', context())).toEqual({ kind: 'none' })
  })

  it('有书纲时打开,并带上已加载的内容', () => {
    const data = { raw_text: '书纲正文' }
    expect(resolveOutlineView('book', context({ bookOutlineId: 'b1', bookOutlineData: data }))).toEqual({
      kind: 'edit',
      target: { type: 'book', outlineId: 'b1', initialJson: data, title: '全书大纲' },
    })
  })
})

describe('resolveOutlineView 分卷大纲', () => {
  const volumes = [
    volume({ id: 'v1', title: '第一卷', volumeIdx: 1 }),
    volume({ id: 'v2', title: '第二卷', volumeIdx: 2 }),
    volume({ id: 'v3', title: '第三卷', volumeIdx: 3 }),
  ]

  it('选中章所在的分卷还没有卷纲时,进入"新建卷纲"入口', () => {
    const result = resolveOutlineView('volume', context({
      chapters: [chapter({ id: 'c1', volumeId: 'v2' })], volumes, selectedChapterId: 'c1',
      volumeOutlineIds: { 1: 'o1' },
    }))
    expect(result).toEqual({ kind: 'new-volume-outline', projectId: 'p1', volumeId: 'v2' })
  })

  it('没选章且全书只有一卷、没有卷纲时,也进入"新建卷纲"入口', () => {
    const result = resolveOutlineView('volume', context({ volumes: [volume({ id: 'v9', volumeIdx: 1 })] }))
    expect(result).toEqual({ kind: 'new-volume-outline', projectId: 'p1', volumeId: 'v9' })
  })

  it('选中章所在的分卷有卷纲时,打开它而不是序号最小的那份', () => {
    const result = resolveOutlineView('volume', context({
      chapters: [chapter({ id: 'c1', volumeId: 'v3' })], volumes, selectedChapterId: 'c1',
      volumeOutlineIds: { 1: 'o1', 3: 'o3' }, volumeOutlines: { 3: { raw_text: '三' } },
    }))
    expect(result).toEqual({
      kind: 'edit',
      target: {
        type: 'volume', volumeId: 'v3', outlineId: 'o3', initialJson: { raw_text: '三' },
        title: '第三卷 · 分卷大纲', volumeIdx: 3,
      },
    })
  })

  it('没选章且有多卷时,退到序号最小的已有卷纲(不看插入顺序)', () => {
    const result = resolveOutlineView('volume', context({
      volumes, volumeOutlineIds: { 3: 'o3', 2: 'o2' },
    }))
    expect(result).toMatchObject({
      kind: 'edit', target: { type: 'volume', volumeId: 'v2', outlineId: 'o2', volumeIdx: 2 },
    })
  })

  it('卷纲内容还没加载时 initialJson 为 null', () => {
    const result = resolveOutlineView('volume', context({
      volumes, volumeOutlineIds: { 2: 'o2' },
    }))
    expect(result).toMatchObject({ kind: 'edit', target: { initialJson: null } })
  })

  it('分卷标题为空时标题回退到"第N卷"', () => {
    const result = resolveOutlineView('volume', context({
      volumes: [volume({ id: 'v2', title: '', volumeIdx: 2 }), volume({ id: 'v3', volumeIdx: 3 })],
      volumeOutlineIds: { 2: 'o2' },
    }))
    expect(result).toMatchObject({ kind: 'edit', target: { title: '第2卷 · 分卷大纲' } })
  })

  it('没有当前项目时不进"新建卷纲"入口,直接退到已有卷纲', () => {
    const result = resolveOutlineView('volume', context({
      projectId: undefined,
      chapters: [chapter({ id: 'c1', volumeId: 'v2' })], volumes, selectedChapterId: 'c1',
      volumeOutlineIds: { 1: 'o1' },
    }))
    expect(result).toMatchObject({ kind: 'edit', target: { volumeId: 'v1', outlineId: 'o1' } })
  })

  it('已有卷纲的序号在分卷列表里找不到时不打开', () => {
    expect(resolveOutlineView('volume', context({ volumes, volumeOutlineIds: { 9: 'o9' } })))
      .toEqual({ kind: 'none' })
  })

  it('没有分卷也没有卷纲时不打开', () => {
    expect(resolveOutlineView('volume', context())).toEqual({ kind: 'none' })
  })

  it('同时兼容后端字段 volume_idx / volume_id 与 store 字段 volumeIdx / volumeId', () => {
    const result = resolveOutlineView('volume', context({
      chapters: [chapter({ id: 'c1', volumeId: '', volume_id: 'v2' })],
      volumes: [volume({ id: 'v1', volumeIdx: 1 }), volume({ id: 'v2', volumeIdx: 1, volume_idx: 5 })],
      selectedChapterId: 'c1', volumeOutlineIds: { 5: 'o5' },
    }))
    expect(result).toMatchObject({ kind: 'edit', target: { volumeId: 'v2', outlineId: 'o5', volumeIdx: 5 } })
  })
})

describe('resolveOutlineView 章节细纲', () => {
  const pick = (outline: unknown, extra: Partial<Chapter> = {}) => resolveOutlineView('chapter', context({
    chapters: [{ ...chapter({ id: 'c1', title: '开端', ...extra }), outline_json: outline } as Chapter],
    selectedChapterId: 'c1',
  }))

  it('没选章或选中的章不在列表里时不打开', () => {
    expect(resolveOutlineView('chapter', context())).toEqual({ kind: 'none' })
    expect(resolveOutlineView('chapter', context({ chapters: [chapter()], selectedChapterId: 'zzz' })))
      .toEqual({ kind: 'none' })
  })

  it('细纲是对象时原样带入', () => {
    expect(pick({ 摘要: '甲' })).toEqual({
      kind: 'edit',
      target: { type: 'chapter', chapterId: 'c1', initialJson: { 摘要: '甲' }, title: '开端 · 章节大纲' },
    })
  })

  it('细纲是未结构化的纯文本时包成 raw_text', () => {
    expect(pick('一段话')).toMatchObject({ target: { initialJson: { raw_text: '一段话' } } })
  })

  it('细纲缺失(undefined 或 null)时 initialJson 为 null,仍然可以打开', () => {
    expect(pick(undefined)).toMatchObject({ kind: 'edit', target: { initialJson: null } })
    expect(pick(null)).toMatchObject({ kind: 'edit', target: { initialJson: null } })
  })

  it('章节标题为空时标题只剩后缀', () => {
    expect(pick({}, { title: '' })).toMatchObject({ target: { title: ' · 章节大纲' } })
  })
})
