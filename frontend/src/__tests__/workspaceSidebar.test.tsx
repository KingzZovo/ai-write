import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WorkspaceSidebar } from '@/components/workspace/WorkspaceSidebar'

const tree = vi.hoisted(() => ({ props: null as Record<string, unknown> | null }))

// 目录树和提交通知有各自的测试,这里换成桩,只验证侧栏如何给它们传参。
vi.mock('@/components/outline/OutlineTree', () => ({
  OutlineTree: (props: Record<string, unknown>) => {
    tree.props = props
    return <div data-testid="tree" data-project-id={String(props.projectId)} />
  },
}))
vi.mock('@/components/workspace/GenerationSubmissionNotice', () => ({
  GenerationSubmissionNotice: ({ projectId }: { projectId: string }) => <div data-testid="notice">{projectId}</div>,
}))

type Props = Parameters<typeof WorkspaceSidebar>[0]

function mount(patch: Partial<Props> = {}) {
  const onBack = vi.fn()
  const onCreateVolume = vi.fn()
  render(<WorkspaceSidebar
    projectId="p1" title="测试书" volumeCount={5} chapterCount={123} completedChapters={45}
    hasBookOutline volumeOutlineCount={4} chaptersWithOutlines={67}
    onBack={onBack} onCreateVolume={onCreateVolume} tree={{}} {...patch} />)
  return { onBack, onCreateVolume }
}

afterEach(() => {
  cleanup()
  tree.props = null
})

describe('WorkspaceSidebar 头部', () => {
  it('显示作品标题;标题缺失时回退到 AI Write', () => {
    mount()
    expect(screen.getByText('测试书')).toBeTruthy()
    cleanup()
    mount({ title: undefined })
    expect(screen.getByText('AI Write')).toBeTruthy()
  })

  it('指标格显示卷数、章数与完成章数', () => {
    mount()
    expect(screen.getByText('5')).toBeTruthy()
    expect(screen.getByText('123')).toBeTruthy()
    expect(screen.getByText('45 完成')).toBeTruthy()
  })

  it('大纲胶囊显示分卷与细纲数量', () => {
    mount()
    expect(screen.getByText('4 个分卷')).toBeTruthy()
    expect(screen.getByText('67 个细纲')).toBeTruthy()
  })

  it('各层大纲齐备时胶囊为绿色,缺失时为琥珀色', () => {
    mount()
    expect(screen.getByText('全书大纲').className).toContain('bg-emerald-50')
    expect(screen.getByText('4 个分卷').className).toContain('bg-emerald-50')
    expect(screen.getByText('67 个细纲').className).toContain('bg-emerald-50')
    cleanup()
    mount({ hasBookOutline: false, volumeOutlineCount: 0, chaptersWithOutlines: 0 })
    expect(screen.getByText('全书大纲').className).toContain('bg-amber-50')
    expect(screen.getByText('0 个分卷').className).toContain('bg-amber-50')
    expect(screen.getByText('0 个细纲').className).toContain('bg-amber-50')
  })

  it('点击"返回项目列表"触发 onBack', () => {
    const { onBack } = mount()
    fireEvent.click(screen.getByText('返回项目列表'))
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('有项目时显示生成提交通知,并带上项目 id', () => {
    mount()
    expect(screen.getByTestId('notice').textContent).toBe('p1')
  })
})

describe('WorkspaceSidebar 目录与新建分卷', () => {
  it('目录树收到项目 id,其余属性原样透传', () => {
    const onChanged = vi.fn()
    mount({ tree: { bookOutlineId: 'b1', selectedOutlineKey: 'book:b1', onChanged } })
    expect(screen.getByTestId('tree').getAttribute('data-project-id')).toBe('p1')
    expect(tree.props).toMatchObject({ projectId: 'p1', bookOutlineId: 'b1', selectedOutlineKey: 'book:b1', onChanged })
  })

  it('点击"新建分卷"触发 onCreateVolume', () => {
    const { onCreateVolume } = mount()
    fireEvent.click(screen.getByText('+ 新建分卷'))
    expect(onCreateVolume).toHaveBeenCalledTimes(1)
  })

  it('项目尚未加载时:目录树拿到空串 id,不显示"新建分卷"和提交通知', () => {
    mount({ projectId: undefined })
    expect(screen.getByTestId('tree').getAttribute('data-project-id')).toBe('')
    expect(screen.queryByText('+ 新建分卷')).toBeNull()
    expect(screen.queryByTestId('notice')).toBeNull()
  })

  it('透传的属性不能覆盖侧栏给的项目 id', () => {
    mount({ tree: { projectId: 'other' } as unknown as Props['tree'] })
    expect(screen.getByTestId('tree').getAttribute('data-project-id')).toBe('p1')
  })
})
