import { describe, expect, it } from 'vitest'
import type { BookOutline } from '@/lib/bookOutline'
import { bookOutlineView, chooseLoadedView, indexVolumeOutlines } from '@/lib/projectOutlineState'

function outline(patch: Partial<BookOutline> = {}): BookOutline {
  return {
    id: 'o1', project_id: 'p1', level: 'book', content_json: { raw_text: '书纲正文' },
    is_confirmed: 0, version: 1, ...patch,
  }
}

describe('bookOutlineView', () => {
  it('没有书纲时全部清空,且不动分卷计划(volumePlan 为 null)', () => {
    expect(bookOutlineView(null)).toEqual({
      preview: '', confirmedId: null, data: null, id: null, volumePlan: null,
    })
  })

  it('有 raw_text 时预览取原文,未确认时 confirmedId 为 null', () => {
    const view = bookOutlineView(outline())
    expect(view).toMatchObject({ preview: '书纲正文', confirmedId: null, id: 'o1', data: { raw_text: '书纲正文' } })
  })

  it('已确认的书纲带出 confirmedId', () => {
    expect(bookOutlineView(outline({ is_confirmed: 1 })).confirmedId).toBe('o1')
  })

  it('没有 raw_text 时预览退回缩进 JSON', () => {
    const view = bookOutlineView(outline({ content_json: { 题材: '玄幻' } }))
    expect(view.preview).toBe(JSON.stringify({ 题材: '玄幻' }, null, 2))
  })

  it('volume_plan 是数组时带出条目,总卷数输入框取其长度', () => {
    const items = [
      { idx: 1, title: '起', theme: 'a', core_conflict: 'b', est_chapters: 100 },
      { idx: 2, title: '承', theme: 'c', core_conflict: 'd', est_chapters: 100 },
    ]
    const view = bookOutlineView(outline({ content_json: { raw_text: 'x', volume_plan: items } }))
    expect(view.volumePlan).toEqual({ items, countInput: '2' })
  })

  it('volume_plan 缺失、为空数组或不是数组时,条目为空且输入框留空', () => {
    const empty = { items: [], countInput: '' }
    expect(bookOutlineView(outline()).volumePlan).toEqual(empty)
    expect(bookOutlineView(outline({ content_json: { volume_plan: [] } })).volumePlan).toEqual(empty)
    expect(bookOutlineView(outline({ content_json: { volume_plan: '三卷' } })).volumePlan).toEqual(empty)
  })
})

describe('indexVolumeOutlines', () => {
  const volumes = [{ id: 'v1', volume_idx: 1 }, { id: 'v2', volume_idx: 2 }, { id: 'v3', volume_idx: 3 }]
  const volumeOutline = (id: string, volumeId: string, extra: Partial<BookOutline> = {}) =>
    outline({ id, level: 'volume', content_json: { volume_id: volumeId, raw_text: `卷纲 ${id}` }, ...extra })

  it('按分卷序号建立内容与 id 两份索引', () => {
    const { contents, ids } = indexVolumeOutlines(
      [volumeOutline('o2', 'v2'), volumeOutline('o1', 'v1')], volumes,
    )
    expect(ids).toEqual({ 1: 'o1', 2: 'o2' })
    expect(contents[2]).toEqual({ volume_id: 'v2', raw_text: '卷纲 o2' })
  })

  it('没有卷纲的分卷不进索引', () => {
    const { contents, ids } = indexVolumeOutlines([volumeOutline('o1', 'v1')], volumes)
    expect(Object.keys(ids)).toEqual(['1'])
    expect(Object.keys(contents)).toEqual(['1'])
  })

  it('同一分卷有多份卷纲时只取已确认、版本更高的那份', () => {
    const { ids } = indexVolumeOutlines([
      volumeOutline('old', 'v1', { version: 1 }),
      volumeOutline('new', 'v1', { version: 2 }),
      volumeOutline('confirmed', 'v1', { version: 1, is_confirmed: 1 }),
    ], volumes)
    expect(ids).toEqual({ 1: 'confirmed' })
  })

  it('分卷序号重复(归属不明)时整个索引为空,不乱挂卷纲', () => {
    const duplicated = [{ id: 'a', volume_idx: 1 }, { id: 'b', volume_idx: 1 }]
    const byIndex = outline({ id: 'o1', level: 'volume', content_json: { volume_idx: 1 } })
    expect(indexVolumeOutlines([byIndex], duplicated)).toEqual({ contents: {}, ids: {} })
  })

  it('书纲与章节层的大纲不会被当成卷纲', () => {
    const { ids } = indexVolumeOutlines([outline({ level: 'book' }), outline({ id: 'c', level: 'chapter' })], volumes)
    expect(ids).toEqual({})
  })

  it('没有分卷或没有大纲时返回空索引', () => {
    expect(indexVolumeOutlines([], volumes)).toEqual({ contents: {}, ids: {} })
    expect(indexVolumeOutlines([volumeOutline('o1', 'v1')], [])).toEqual({ contents: {}, ids: {} })
  })
})

describe('chooseLoadedView', () => {
  it('已有分卷就进编辑器,不看书纲状态', () => {
    expect(chooseLoadedView(3, null)).toEqual({ view: 'editor' })
    expect(chooseLoadedView(1, { is_confirmed: 0 })).toEqual({ view: 'editor' })
  })

  it('没有分卷、书纲已确认时进向导第 2 步', () => {
    expect(chooseLoadedView(0, { is_confirmed: 1 })).toEqual({ view: 'wizard', step: 2 })
  })

  it('没有分卷、书纲未确认时进向导第 1 步', () => {
    expect(chooseLoadedView(0, { is_confirmed: 0 })).toEqual({ view: 'wizard', step: 1 })
  })

  it('没有分卷也没有书纲时进向导第 1 步', () => {
    expect(chooseLoadedView(0, null)).toEqual({ view: 'wizard', step: 1 })
  })
})
