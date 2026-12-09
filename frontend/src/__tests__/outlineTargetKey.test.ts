import { describe, expect, it } from 'vitest'
import { targetKey, type OutlineEditTarget } from '@/components/outline/OutlineEditor'

describe('targetKey', () => {
  it('全书大纲和分卷大纲用 类型:大纲 id', () => {
    const book: OutlineEditTarget = { type: 'book', outlineId: 'b1', initialJson: null, title: '全书大纲' }
    const volume: OutlineEditTarget = {
      type: 'volume', outlineId: 'o2', volumeId: 'v2', initialJson: null, title: '第二卷', volumeIdx: 2,
    }
    expect(targetKey(book)).toBe('book:b1')
    expect(targetKey(volume)).toBe('volume:o2')
  })

  it('章节细纲用 chapter:章节 id,与大纲 id 无关', () => {
    const chapter: OutlineEditTarget = { type: 'chapter', chapterId: 'c9', initialJson: null, title: '开端' }
    expect(targetKey(chapter)).toBe('chapter:c9')
  })

  it('不同层级即使 id 相同也得到不同的键', () => {
    const book: OutlineEditTarget = { type: 'book', outlineId: 'x', initialJson: null, title: '' }
    const volume: OutlineEditTarget = { type: 'volume', outlineId: 'x', volumeId: 'v', initialJson: null, title: '' }
    const chapter: OutlineEditTarget = { type: 'chapter', chapterId: 'x', initialJson: null, title: '' }
    expect(new Set([targetKey(book), targetKey(volume), targetKey(chapter)]).size).toBe(3)
  })
})
