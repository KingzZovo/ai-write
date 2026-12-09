import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GraphTab, MemoryTab, ReviewTab } from '@/components/workspace/WorkbenchTabs'

// 懒加载面板各有自己的测试;这里换成把 props 序列化出来的桩,只验证标签页如何给它们传参。
vi.mock('next/dynamic', () => ({
  default: () => function PanelStub(props: Record<string, unknown>) {
    return <div data-testid="panel" data-props={JSON.stringify(props)} />
  },
}))

const panelProps = () => screen.queryAllByTestId('panel').map((node) => JSON.parse(node.getAttribute('data-props') || '{}'))

afterEach(() => cleanup())

describe('ReviewTab', () => {
  type Props = Parameters<typeof ReviewTab>[0]
  const mount = (patch: Partial<Props> = {}) => render(<ReviewTab
    projectId="p1" selectedChapterId="c1" completedChapters={12} draftChapters={3} reviewChapters={4} {...patch} />)

  it('审查中心显示完成、草稿、复核三个计数', () => {
    mount()
    expect(screen.getByText('审查中心')).toBeTruthy()
    expect(screen.getByText('12')).toBeTruthy()
    expect(screen.getByText('3')).toBeTruthy()
    expect(screen.getByText('4')).toBeTruthy()
    for (const label of ['完成', '草稿', '复核']) expect(screen.getByText(label)).toBeTruthy()
  })

  it('选中章节时依次渲染质量评估、质量检查、去 AI 味、版本历史,并把章节 id 传给面板', () => {
    mount()
    for (const title of ['质量评估', '质量检查详情', '去 AI 味检查', '版本历史']) {
      expect(screen.getByRole('heading', { name: title })).toBeTruthy()
    }
    expect(screen.queryByText('未选章节')).toBeNull()
    expect(panelProps().slice(0, 4)).toEqual([
      { chapterId: 'c1' }, { chapterId: 'c1' }, { chapterId: 'c1' }, { chapterId: 'c1' },
    ])
  })

  it('没选章节时只提示先选章,不渲染任何章节级面板', () => {
    mount({ selectedChapterId: null })
    expect(screen.getByRole('heading', { name: '未选章节' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: '质量评估' })).toBeNull()
    expect(screen.queryByRole('heading', { name: '版本历史' })).toBeNull()
  })

  it('有项目时渲染级联任务面板并带上项目与章节 id', () => {
    mount()
    expect(screen.getByRole('heading', { name: '级联任务' })).toBeTruthy()
    expect(panelProps().at(-1)).toEqual({ projectId: 'p1', chapterId: 'c1' })
  })

  it('没选章节时级联任务面板不带章节 id(为 undefined,序列化后缺失)', () => {
    mount({ selectedChapterId: null })
    expect(panelProps()).toEqual([{ projectId: 'p1' }])
  })

  it('项目尚未加载时不渲染级联任务', () => {
    mount({ projectId: undefined, selectedChapterId: null })
    expect(screen.queryByRole('heading', { name: '级联任务' })).toBeNull()
    expect(panelProps()).toEqual([])
  })
})

describe('MemoryTab', () => {
  type Props = Parameters<typeof MemoryTab>[0]
  const mount = (patch: Partial<Props> = {}) => {
    const onOpenDrawer = vi.fn()
    render(<MemoryTab hasBookOutline volumeOutlineCount={4} chaptersWithOutlines={67} totalWords={1234567}
      onOpenDrawer={onOpenDrawer} {...patch} />)
    return { onOpenDrawer }
  }

  it('记忆中心显示分卷记忆、章节快照与千分位总字数', () => {
    mount()
    expect(screen.getByText('4')).toBeTruthy()
    expect(screen.getByText('67')).toBeTruthy()
    expect(screen.getByText((1234567).toLocaleString())).toBeTruthy()
  })

  it('有全书大纲显示"已接入",没有显示"缺失"', () => {
    mount()
    expect(screen.getByText('已接入')).toBeTruthy()
    cleanup()
    mount({ hasBookOutline: false })
    expect(screen.getByText('缺失')).toBeTruthy()
    expect(screen.queryByText('已接入')).toBeNull()
  })

  it.each([
    ['设定集', 'settings'],
    ['角色关系', 'relationship'],
    ['人物认知', 'cognition'],
    ['伏笔追踪', 'foreshadow'],
    ['三线平衡', 'strand'],
  ])('点击"%s"请求打开 %s 抽屉', (label, drawer) => {
    const { onOpenDrawer } = mount()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(label) }))
    expect(onOpenDrawer).toHaveBeenCalledTimes(1)
    expect(onOpenDrawer).toHaveBeenCalledWith(drawer)
  })
})

describe('GraphTab', () => {
  type Props = Parameters<typeof GraphTab>[0]
  const mount = (patch: Partial<Props> = {}) => {
    const onOpenDrawer = vi.fn()
    render(<GraphTab projectId="p1" completedChapters={45} chaptersWithOutlines={67} onOpenDrawer={onOpenDrawer} {...patch} />)
    return { onOpenDrawer }
  }

  it('有项目时提供指向独立关系图页面的新窗口链接', () => {
    mount()
    const link = screen.getByRole('link', { name: /打开独立关系图页面/ })
    expect(link.getAttribute('href')).toBe('/relationship-graph?id=p1')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noreferrer')
  })

  it('项目尚未加载时不显示关系图链接', () => {
    mount({ projectId: undefined })
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('正式记忆状态写出完成章数与细纲数', () => {
    mount()
    expect(screen.getByText(/当前项目已有 45 章完成、67 章细纲/)).toBeTruthy()
  })

  it.each([
    ['角色关系网络', 'relationship'],
    ['伏笔关联', 'foreshadow'],
    ['剧情线平衡', 'strand'],
  ])('点击"%s"请求打开 %s 抽屉', (label, drawer) => {
    const { onOpenDrawer } = mount()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(label) }))
    expect(onOpenDrawer).toHaveBeenCalledTimes(1)
    expect(onOpenDrawer).toHaveBeenCalledWith(drawer)
  })
})
