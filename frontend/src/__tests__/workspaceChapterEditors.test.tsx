import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChapterSummaryEditor } from '@/components/workspace/ChapterSummaryEditor'
import { ChapterTargetWordsEditor } from '@/components/workspace/ChapterTargetWordsEditor'
import { GenerationProgressStrip } from '@/components/workspace/GenerationProgressStrip'
import { apiFetch } from '@/lib/api'
import type { Chapter } from '@/stores/projectStore'

vi.mock('@/lib/api', () => ({ apiFetch: vi.fn() }))

function chapter(patch: Partial<Chapter> = {}): Chapter {
  return {
    id: 'c1', volumeId: 'v1', title: '第一章', chapterIdx: 1,
    contentText: '', wordCount: 0, status: 'draft', ...patch,
  }
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

describe('GenerationProgressStrip', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-09T10:00:00Z'))
  })

  it('按 startedAt 显示已用时间,每秒刷新', () => {
    render(<GenerationProgressStrip phase="写作中" startedAt={Date.now() - 65_000} onCancel={vi.fn()} />)
    expect(screen.getByText('写作中')).toBeTruthy()
    expect(screen.getByText('1:05')).toBeTruthy()
    act(() => { vi.advanceTimersByTime(2000) })
    expect(screen.getByText('1:07')).toBeTruthy()
  })

  it('没有 startedAt 时显示 0:00,不会出现负数', () => {
    render(<GenerationProgressStrip phase="准备" startedAt={null} onCancel={vi.fn()} />)
    expect(screen.getByText('0:00')).toBeTruthy()
    cleanup()
    render(<GenerationProgressStrip phase="准备" startedAt={Date.now() + 30_000} onCancel={vi.fn()} />)
    expect(screen.getByText('0:00')).toBeTruthy()
  })

  it('点击"取消生成"触发回调', () => {
    const onCancel = vi.fn()
    render(<GenerationProgressStrip phase="写作中" startedAt={null} onCancel={onCancel} />)
    fireEvent.click(screen.getByText('取消生成'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('卸载后清除计时器', () => {
    const clear = vi.spyOn(globalThis, 'clearInterval')
    const { unmount } = render(<GenerationProgressStrip phase="写作中" startedAt={null} onCancel={vi.fn()} />)
    unmount()
    expect(clear).toHaveBeenCalled()
  })
})

describe('ChapterSummaryEditor', () => {
  it('折叠时只露出前 30 字,超长加省略号;展开后显示全文', () => {
    const summary = '甲'.repeat(31)
    render(<ChapterSummaryEditor projectId="p1" chapter={chapter({ summary })} onSaved={vi.fn()} />)
    expect(screen.getByText('甲'.repeat(30) + '…')).toBeTruthy()
    fireEvent.click(screen.getByText('展开'))
    expect(screen.getByText(summary)).toBeTruthy()
  })

  it('没有摘要时展开显示"暂无摘要。"', () => {
    render(<ChapterSummaryEditor projectId="p1" chapter={chapter()} onSaved={vi.fn()} />)
    fireEvent.click(screen.getByText('展开'))
    expect(screen.getByText('暂无摘要。')).toBeTruthy()
  })

  it('保存时去掉首尾空白,PUT 到章节接口并回调', async () => {
    vi.mocked(apiFetch).mockResolvedValue({})
    const onSaved = vi.fn()
    render(<ChapterSummaryEditor projectId="p1" chapter={chapter({ summary: '旧' })} onSaved={onSaved} />)
    fireEvent.click(screen.getByText('展开'))
    fireEvent.click(screen.getByText('编辑'))
    fireEvent.change(screen.getByPlaceholderText(/概括本章剧情要点/), { target: { value: '  新摘要  ' } })
    fireEvent.click(screen.getByText('保存'))
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith('新摘要'))
    expect(apiFetch).toHaveBeenCalledWith('/api/projects/p1/chapters/c1', {
      method: 'PUT', body: JSON.stringify({ summary: '新摘要' }),
    })
    expect(screen.queryByPlaceholderText(/概括本章剧情要点/)).toBeNull()
  })

  it('清空摘要保存为 null', async () => {
    vi.mocked(apiFetch).mockResolvedValue({})
    const onSaved = vi.fn()
    render(<ChapterSummaryEditor projectId="p1" chapter={chapter({ summary: '旧' })} onSaved={onSaved} />)
    fireEvent.click(screen.getByText('展开'))
    fireEvent.click(screen.getByText('编辑'))
    fireEvent.change(screen.getByPlaceholderText(/概括本章剧情要点/), { target: { value: '   ' } })
    fireEvent.click(screen.getByText('保存'))
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(null))
    expect(vi.mocked(apiFetch).mock.calls[0][1]).toEqual({
      method: 'PUT', body: JSON.stringify({ summary: null }),
    })
  })

  it('保存失败时提示并留在编辑态,不回调', async () => {
    vi.mocked(apiFetch).mockRejectedValue(new Error('boom'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const onSaved = vi.fn()
    render(<ChapterSummaryEditor projectId="p1" chapter={chapter({ summary: '旧' })} onSaved={onSaved} />)
    fireEvent.click(screen.getByText('展开'))
    fireEvent.click(screen.getByText('编辑'))
    fireEvent.click(screen.getByText('保存'))
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('保存摘要失败，请重试。'))
    expect(onSaved).not.toHaveBeenCalled()
    expect(screen.getByPlaceholderText(/概括本章剧情要点/)).toBeTruthy()
    // 失败后按钮恢复可点,不会卡在"保存中..."
    expect(screen.getByText('保存')).toBeTruthy()
  })

  it('取消编辑会丢弃草稿', () => {
    render(<ChapterSummaryEditor projectId="p1" chapter={chapter({ summary: '旧' })} onSaved={vi.fn()} />)
    fireEvent.click(screen.getByText('展开'))
    fireEvent.click(screen.getByText('编辑'))
    fireEvent.change(screen.getByPlaceholderText(/概括本章剧情要点/), { target: { value: '草稿' } })
    fireEvent.click(screen.getByText('取消'))
    expect(apiFetch).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('编辑'))
    expect((screen.getByPlaceholderText(/概括本章剧情要点/) as HTMLTextAreaElement).value).toBe('旧')
  })

  it('切换章节时重置草稿并退出编辑态', () => {
    const { rerender } = render(
      <ChapterSummaryEditor projectId="p1" chapter={chapter({ summary: '甲章摘要' })} onSaved={vi.fn()} />,
    )
    fireEvent.click(screen.getByText('展开'))
    fireEvent.click(screen.getByText('编辑'))
    fireEvent.change(screen.getByPlaceholderText(/概括本章剧情要点/), { target: { value: '未保存草稿' } })
    rerender(
      <ChapterSummaryEditor projectId="p1" chapter={chapter({ id: 'c2', summary: '乙章摘要' })} onSaved={vi.fn()} />,
    )
    expect(screen.queryByPlaceholderText(/概括本章剧情要点/)).toBeNull()
    expect(screen.getByText('乙章摘要')).toBeTruthy()
  })
})

describe('ChapterTargetWordsEditor', () => {
  it('章已设置时显示千分位字数,没有"默认"后缀', () => {
    render(<ChapterTargetWordsEditor projectId="p1" chapter={chapter({ target_word_count: 2000 })}
      projectDefault={4000} onSaved={vi.fn()} />)
    expect(screen.getByText('目标 2,000 字')).toBeTruthy()
  })

  it('章未设置时回退到项目默认并标注"（默认）"', () => {
    render(<ChapterTargetWordsEditor projectId="p1" chapter={chapter()} projectDefault={4000} onSaved={vi.fn()} />)
    expect(screen.getByText('目标 4,000 字（默认）')).toBeTruthy()
  })

  it('章和项目都没设置时显示"未设"', () => {
    render(<ChapterTargetWordsEditor projectId="p1" chapter={chapter()} projectDefault={null} onSaved={vi.fn()} />)
    expect(screen.getByText('目标 未设')).toBeTruthy()
  })

  it('回车保存为整数并回调', async () => {
    vi.mocked(apiFetch).mockResolvedValue({})
    const onSaved = vi.fn()
    render(<ChapterTargetWordsEditor projectId="p1" chapter={chapter()} projectDefault={4000} onSaved={onSaved} />)
    fireEvent.click(screen.getByText(/目标 4,000 字/))
    const input = screen.getByPlaceholderText('4000')
    fireEvent.change(input, { target: { value: '2500' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(apiFetch).toHaveBeenCalledWith('/api/projects/p1/chapters/c1', {
      method: 'PUT', body: JSON.stringify({ target_word_count: 2500 }),
    })
  })

  it('清空输入保存为 null(回到项目默认)', async () => {
    vi.mocked(apiFetch).mockResolvedValue({})
    const onSaved = vi.fn()
    render(<ChapterTargetWordsEditor projectId="p1" chapter={chapter({ target_word_count: 2000 })}
      projectDefault={4000} onSaved={onSaved} />)
    fireEvent.click(screen.getByText('目标 2,000 字'))
    const input = screen.getByPlaceholderText('4000')
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(vi.mocked(apiFetch).mock.calls[0][1]).toEqual({
      method: 'PUT', body: JSON.stringify({ target_word_count: null }),
    })
  })

  it.each(['0', '-5'])('非正数 %s 不发请求,仍停留在编辑态', async value => {
    const onSaved = vi.fn()
    render(<ChapterTargetWordsEditor projectId="p1" chapter={chapter()} projectDefault={4000} onSaved={onSaved} />)
    fireEvent.click(screen.getByText(/目标 4,000 字/))
    const input = screen.getByPlaceholderText('4000')
    fireEvent.change(input, { target: { value } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await act(async () => { await Promise.resolve() })
    expect(apiFetch).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
    expect(screen.getByPlaceholderText('4000')).toBeTruthy()
  })

  it('没有项目默认时输入框占位符为"默认"', () => {
    render(<ChapterTargetWordsEditor projectId="p1" chapter={chapter()} projectDefault={undefined} onSaved={vi.fn()} />)
    fireEvent.click(screen.getByText('目标 未设'))
    expect(screen.getByPlaceholderText('默认')).toBeTruthy()
  })
})
