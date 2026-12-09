import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WizardDoneStep } from '@/components/workspace/WizardDoneStep'
import type { Chapter, Volume } from '@/stores/projectStore'

// 卷纲展示块有自己的测试;这里换成把数据序列化出来的桩,只验证向导如何给它传参。
vi.mock('@/components/outline/VolumeOutlineBlock', () => ({
  VolumeOutlineBlock: ({ data }: { data: Record<string, unknown> }) => (
    <div data-testid="outline-block">{JSON.stringify(data)}</div>
  ),
}))

function volume(patch: Partial<Volume> = {}): Volume {
  return { id: 'v1', projectId: 'p1', title: '第一卷', volumeIdx: 1, ...patch }
}

function chapter(patch: Partial<Chapter> = {}): Chapter {
  return {
    id: 'c1', volumeId: 'v1', title: '章', chapterIdx: 1,
    contentText: '', wordCount: 0, status: 'draft', ...patch,
  }
}

type Props = Parameters<typeof WizardDoneStep>[0]

function mount(patch: Partial<Props> = {}) {
  const onStart = vi.fn()
  render(<WizardDoneStep
    progress="" volumes={[volume()]} chapters={[]} volumeOutlines={{}} onStart={onStart} {...patch} />)
  return { onStart }
}

afterEach(() => cleanup())

describe('WizardDoneStep 标题与进度', () => {
  it('显示第三步标题和引导语', () => {
    mount()
    expect(screen.getByRole('heading', { name: '第三步：完成' })).toBeTruthy()
    expect(screen.getByText(/分卷与章节已创建完毕/)).toBeTruthy()
  })

  it('有进度文案时显示绿色提示条,没有时不渲染', () => {
    mount({ progress: '已创建 3 卷 300 章' })
    expect(screen.getByText('已创建 3 卷 300 章').className).toContain('bg-green-50')
    cleanup()
    mount({ progress: '' })
    expect(document.querySelector('.bg-green-50')).toBeNull()
  })
})

describe('WizardDoneStep 分卷列表', () => {
  it('每卷一行,显示卷名和该卷章数', () => {
    mount({
      volumes: [volume({ id: 'v1', title: '第一卷' }), volume({ id: 'v2', title: '第二卷', volumeIdx: 2 })],
      chapters: [
        chapter({ id: 'a', volumeId: 'v1' }),
        chapter({ id: 'b', volumeId: 'v1' }),
        chapter({ id: 'c', volumeId: 'v2' }),
      ],
    })
    expect(screen.getByText('第一卷')).toBeTruthy()
    expect(screen.getByText('第二卷')).toBeTruthy()
    expect(screen.getByText('2 章')).toBeTruthy()
    expect(screen.getByText('1 章')).toBeTruthy()
  })

  it('章节归属同时认后端字段 volume_id 与 store 字段 volumeId', () => {
    mount({
      chapters: [
        chapter({ id: 'a', volumeId: 'v1' }),
        chapter({ id: 'b', volumeId: '', volume_id: 'v1' }),
        chapter({ id: 'c', volumeId: 'other' }),
      ],
    })
    expect(screen.getByText('2 章')).toBeTruthy()
  })

  it('没有任何章节的分卷显示 0 章', () => {
    mount()
    expect(screen.getByText('0 章')).toBeTruthy()
  })

  it('没有分卷时不渲染任何分卷行,但仍可开始创作', () => {
    const { onStart } = mount({ volumes: [] })
    expect(document.querySelectorAll('details')).toHaveLength(0)
    fireEvent.click(screen.getByText('开始创作'))
    expect(onStart).toHaveBeenCalledTimes(1)
  })
})

describe('WizardDoneStep 分卷大纲', () => {
  it('按分卷序号取大纲交给展示块', () => {
    mount({
      volumes: [volume({ id: 'v2', volumeIdx: 2, title: '第二卷' })],
      volumeOutlines: { 1: { raw_text: '一卷的大纲' }, 2: { raw_text: '二卷的大纲' } },
    })
    expect(screen.getByTestId('outline-block').textContent).toBe(JSON.stringify({ raw_text: '二卷的大纲' }))
  })

  it('后端字段 volume_idx 优先于 store 字段 volumeIdx', () => {
    mount({
      volumes: [volume({ volumeIdx: 1, volume_idx: 5 })],
      volumeOutlines: { 1: { raw_text: '旧序号' }, 5: { raw_text: '新序号' } },
    })
    expect(screen.getByTestId('outline-block').textContent).toBe(JSON.stringify({ raw_text: '新序号' }))
  })

  it('该卷没有大纲时显示"暂无大纲",不渲染展示块', () => {
    mount({ volumes: [volume({ volumeIdx: 3 })], volumeOutlines: { 1: { raw_text: '别的卷' } } })
    expect(screen.getByText('暂无大纲')).toBeTruthy()
    expect(screen.queryByTestId('outline-block')).toBeNull()
  })
})

describe('WizardDoneStep 开始创作', () => {
  it('点击"开始创作"只触发一次 onStart', () => {
    const { onStart } = mount()
    fireEvent.click(screen.getByText('开始创作'))
    expect(onStart).toHaveBeenCalledTimes(1)
  })
})
