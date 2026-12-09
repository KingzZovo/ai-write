import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WritingTab } from '@/components/workspace/WritingTab'

const captured = vi.hoisted(() => ({
  generate: null as Record<string, unknown> | null,
  queue: null as Record<string, unknown> | null,
  guide: null as Record<string, unknown> | null,
}))

// 三个子面板各有自己的测试;这里换成记录 props 的桩,只验证标签页如何给它们传参。
vi.mock('@/components/panels/GeneratePanel', () => ({
  GeneratePanel: (props: Record<string, unknown>) => {
    captured.generate = props
    return <div data-testid="generate" />
  },
}))
vi.mock('@/components/workspace/TaskQueuePanel', () => ({
  TaskQueuePanel: (props: Record<string, unknown>) => {
    captured.queue = props
    return <div data-testid="queue" />
  },
}))
vi.mock('next/dynamic', () => ({
  default: () => function GuideStub(props: Record<string, unknown>) {
    captured.guide = props
    return <div data-testid="guide" />
  },
}))

type Props = Parameters<typeof WritingTab>[0]

function mount(patch: Partial<Props> = {}) {
  const onOpenDrawer = vi.fn()
  const onRefreshQueue = vi.fn()
  const generatePanel = { projectId: 'p1', selectedChapterId: 'c1', onGenerate: vi.fn() }
  const taskQueue = { tasks: [], cancelUnavailable: false, onCancel: vi.fn(), onRefreshChapter: vi.fn(), onReviewVolume: vi.fn() }
  render(<WritingTab
    hasBookOutline hasVolumeOutline hasChapterOutline
    generatePanel={generatePanel} taskQueue={taskQueue}
    queueError={null} onRefreshQueue={onRefreshQueue} guideProjectId="p1" onOpenDrawer={onOpenDrawer}
    {...patch} />)
  return { onOpenDrawer, onRefreshQueue, generatePanel, taskQueue }
}

afterEach(() => {
  cleanup()
  captured.generate = null
  captured.queue = null
  captured.guide = null
})

describe('WritingTab 草稿闸门', () => {
  it('三层大纲齐备时:全书大纲"已确认",卷纲与细纲"已接入",均为绿色', () => {
    mount()
    expect(screen.getByText('已确认').className).toContain('bg-emerald-50')
    const linked = screen.getAllByText('已接入')
    expect(linked).toHaveLength(2)
    for (const pill of linked) expect(pill.className).toContain('bg-emerald-50')
    expect(screen.queryByText('缺失')).toBeNull()
  })

  it('三层都缺时全部显示"缺失",均为琥珀色', () => {
    mount({ hasBookOutline: false, hasVolumeOutline: false, hasChapterOutline: false })
    const missing = screen.getAllByText('缺失')
    expect(missing).toHaveLength(3)
    for (const pill of missing) expect(pill.className).toContain('bg-amber-50')
    expect(screen.queryByText('已确认')).toBeNull()
    expect(screen.queryByText('已接入')).toBeNull()
  })

  it('三层状态互相独立:只缺卷纲时另外两项仍为已就绪', () => {
    mount({ hasVolumeOutline: false })
    expect(screen.getByText('已确认')).toBeTruthy()
    expect(screen.getAllByText('缺失')).toHaveLength(1)
    expect(screen.getAllByText('已接入')).toHaveLength(1)
  })

  it('说明草稿只流入编辑区、链路完整后再正式保存', () => {
    mount()
    expect(screen.getByText(/正文生成只作为草稿流入编辑区/)).toBeTruthy()
  })
})

describe('WritingTab 生成设置与弧进度', () => {
  it('生成设置把 generatePanel 的属性原样交给面板', () => {
    const { generatePanel } = mount()
    expect(screen.getByRole('heading', { name: '生成设置' })).toBeTruthy()
    expect(captured.generate).toMatchObject(generatePanel)
    expect(captured.generate?.onGenerate).toBe(generatePanel.onGenerate)
  })

  it('点击"审读与确认本弧"请求打开 arc 抽屉', () => {
    const { onOpenDrawer } = mount()
    fireEvent.click(screen.getByRole('button', { name: /审读与确认本弧/ }))
    expect(onOpenDrawer).toHaveBeenCalledTimes(1)
    expect(onOpenDrawer).toHaveBeenCalledWith('arc')
  })
})

describe('WritingTab 任务队列', () => {
  it('把 taskQueue 的属性原样交给队列面板', () => {
    const { taskQueue } = mount()
    expect(screen.getByRole('heading', { name: '任务队列' })).toBeTruthy()
    expect(captured.queue).toMatchObject(taskQueue)
    expect(captured.queue?.onCancel).toBe(taskQueue.onCancel)
    expect(captured.queue?.onReviewVolume).toBe(taskQueue.onReviewVolume)
  })

  it('没有错误时不显示告警和重新读取按钮', () => {
    mount()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText('重新读取后台任务')).toBeNull()
  })

  it('有错误时显示告警,点击"重新读取后台任务"触发刷新', () => {
    const { onRefreshQueue } = mount({ queueError: '后台任务读取失败' })
    expect(screen.getByRole('alert').textContent).toBe('后台任务读取失败')
    fireEvent.click(screen.getByText('重新读取后台任务'))
    expect(onRefreshQueue).toHaveBeenCalledTimes(1)
  })

  it('队列有错误时仍然渲染队列面板', () => {
    mount({ queueError: '读取失败' })
    expect(screen.getByTestId('queue')).toBeTruthy()
  })
})

describe('WritingTab 写作指南', () => {
  it('把 guideProjectId 传给写作指南面板', () => {
    mount({ guideProjectId: 'p9' })
    expect(screen.getByRole('heading', { name: '写作指南' })).toBeTruthy()
    expect(captured.guide).toEqual({ projectId: 'p9' })
  })

  it('URL 里没有项目 id(null)时也照常渲染,projectId 为 null', () => {
    mount({ guideProjectId: null })
    expect(screen.getByTestId('guide')).toBeTruthy()
    expect(captured.guide).toEqual({ projectId: null })
  })
})
