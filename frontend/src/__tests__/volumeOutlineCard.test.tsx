import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { VolumeOutlineCard } from '@/components/workspace/VolumeOutlineCard'
import { apiFetch } from '@/lib/api'
import type { Volume } from '@/stores/projectStore'

vi.mock('@/lib/api', () => ({ apiFetch: vi.fn() }))
// 大纲编辑器是 next/dynamic 懒加载的,这里换成只暴露 onClose / onSaved 的桩。
vi.mock('next/dynamic', () => ({
  default: () => function EditorStub({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
    return <div data-testid="editor-stub">
      <button onClick={onClose}>桩-关闭</button>
      <button onClick={onSaved}>桩-已保存</button>
    </div>
  },
}))

function volume(patch: Partial<Volume> = {}): Volume {
  return { id: 'v1', projectId: 'p1', title: '第一卷', volumeIdx: 2, ...patch }
}

function mount(props: { onSaved?: () => void; onVolumeChanged?: () => void; vol?: Volume } = {}) {
  const onSaved = props.onSaved ?? vi.fn()
  const onVolumeChanged = props.onVolumeChanged ?? vi.fn()
  render(<VolumeOutlineCard volume={props.vol ?? volume()} data={{ raw_text: '大纲正文甲' }}
    projectId="p1" onSaved={onSaved} onVolumeChanged={onVolumeChanged} />)
  return { onSaved, onVolumeChanged }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

describe('VolumeOutlineCard 展示与大纲编辑', () => {
  it('显示卷名和大纲正文', () => {
    mount()
    expect(screen.getByText('第一卷')).toBeTruthy()
    expect(screen.getByText('大纲正文甲')).toBeTruthy()
  })

  it('点击"编辑大纲"进入编辑器,桩的 onClose 回到只读,onSaved 透传给父级', () => {
    const { onSaved } = mount()
    fireEvent.click(screen.getByText('编辑大纲'))
    expect(screen.getByTestId('editor-stub')).toBeTruthy()
    expect(screen.queryByText('大纲正文甲')).toBeNull()
    expect(screen.getByText('收起编辑稿')).toBeTruthy()
    fireEvent.click(screen.getByText('桩-已保存'))
    expect(onSaved).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText('桩-关闭'))
    expect(screen.queryByTestId('editor-stub')).toBeNull()
    expect(screen.getByText('大纲正文甲')).toBeTruthy()
  })
})

describe('VolumeOutlineCard 重命名', () => {
  it('保存时去掉首尾空白,PUT 到分卷接口并通知父级', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ id: 'v1', title: '新卷名' })
    const { onVolumeChanged } = mount()
    fireEvent.click(screen.getByTitle('重命名本卷'))
    fireEvent.change(screen.getByDisplayValue('第一卷'), { target: { value: '  新卷名  ' } })
    fireEvent.click(screen.getByText('保存名'))
    await waitFor(() => expect(onVolumeChanged).toHaveBeenCalledTimes(1))
    expect(apiFetch).toHaveBeenCalledWith('/api/projects/p1/volumes/v1', {
      method: 'PUT', body: JSON.stringify({ title: '新卷名' }),
    })
    expect(screen.queryByDisplayValue('新卷名')).toBeNull()
  })

  it('卷名为空白时不发请求', async () => {
    const { onVolumeChanged } = mount()
    fireEvent.click(screen.getByTitle('重命名本卷'))
    fireEvent.change(screen.getByDisplayValue('第一卷'), { target: { value: '   ' } })
    fireEvent.click(screen.getByText('保存名'))
    await Promise.resolve()
    expect(apiFetch).not.toHaveBeenCalled()
    expect(onVolumeChanged).not.toHaveBeenCalled()
  })

  it('返回的是另一分卷的结果时报"未确认",不通知父级,留在编辑态', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ id: 'other', title: '别的卷' })
    const { onVolumeChanged } = mount()
    fireEvent.click(screen.getByTitle('重命名本卷'))
    fireEvent.change(screen.getByDisplayValue('第一卷'), { target: { value: '新卷名' } })
    fireEvent.click(screen.getByText('保存名'))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('卷名保存未确认，请重新读取目录核对。'))
    expect(onVolumeChanged).not.toHaveBeenCalled()
    expect(screen.getByDisplayValue('新卷名')).toBeTruthy()
  })

  it('请求失败同样报"未确认",且保存按钮恢复可点', async () => {
    vi.mocked(apiFetch).mockRejectedValue(new Error('boom'))
    mount()
    fireEvent.click(screen.getByTitle('重命名本卷'))
    fireEvent.click(screen.getByText('保存名'))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('卷名保存未确认，请重新读取目录核对。'))
    expect(screen.getByText('保存名')).toBeTruthy()
  })

  it('取消重命名会丢弃草稿并还原卷名', () => {
    mount()
    fireEvent.click(screen.getByTitle('重命名本卷'))
    fireEvent.change(screen.getByDisplayValue('第一卷'), { target: { value: '草稿' } })
    fireEvent.click(screen.getByText('取消'))
    expect(apiFetch).not.toHaveBeenCalled()
    expect(screen.getByText('第一卷')).toBeTruthy()
    fireEvent.click(screen.getByTitle('重命名本卷'))
    expect(screen.getByDisplayValue('第一卷')).toBeTruthy()
  })
})

describe('VolumeOutlineCard 移动分卷', () => {
  const list = [
    { id: 'v0', volumeIdx: 1, volume_idx: 1, title: '序卷' },
    { id: 'v1', volumeIdx: 2, volume_idx: 2, title: '第一卷' },
    { id: 'v2', volumeIdx: 3, volume_idx: 3, title: '第二卷' },
  ]

  it('上移:先重读目录,再带期望序号 POST move,最后通知父级', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(list).mockResolvedValueOnce({})
    const { onVolumeChanged } = mount()
    fireEvent.click(screen.getByTitle('上移'))
    await waitFor(() => expect(onVolumeChanged).toHaveBeenCalledTimes(1))
    expect(vi.mocked(apiFetch).mock.calls[0][0]).toBe('/api/projects/p1/volumes')
    expect(vi.mocked(apiFetch).mock.calls[1]).toEqual(['/api/projects/p1/volumes/v1/move', {
      method: 'POST',
      body: JSON.stringify({ neighbor_id: 'v0', expected_idx: 2, expected_neighbor_idx: 1 }),
    }])
  })

  it('下移取后一卷作为邻居', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(list).mockResolvedValueOnce({})
    const { onVolumeChanged } = mount()
    fireEvent.click(screen.getByTitle('下移'))
    await waitFor(() => expect(onVolumeChanged).toHaveBeenCalledTimes(1))
    expect(JSON.parse(vi.mocked(apiFetch).mock.calls[1][1]!.body as string)).toEqual({
      neighbor_id: 'v2', expected_idx: 2, expected_neighbor_idx: 3,
    })
  })

  it('已在第一卷时上移只提示,不发 move 请求', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce([list[1], list[2]])
    const { onVolumeChanged } = mount()
    fireEvent.click(screen.getByTitle('上移'))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('已是第一卷。'))
    expect(apiFetch).toHaveBeenCalledTimes(1)
    expect(onVolumeChanged).not.toHaveBeenCalled()
  })

  it('已在最后一卷时下移只提示', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce([list[0], list[1]])
    mount()
    fireEvent.click(screen.getByTitle('下移'))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('已是最后一卷。'))
    expect(apiFetch).toHaveBeenCalledTimes(1)
  })

  it('目录里已找不到当前分卷时提示重新读取', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce([list[0], list[2]])
    mount()
    fireEvent.click(screen.getByTitle('上移'))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('当前分卷已变化，请重新读取目录。'))
    expect(apiFetch).toHaveBeenCalledTimes(1)
  })

  it('move 失败时提示"未确认",并仍通知父级重新读取目录', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(list).mockRejectedValueOnce(new Error('boom'))
    const { onVolumeChanged } = mount()
    fireEvent.click(screen.getByTitle('上移'))
    await waitFor(() => expect(screen.getByRole('alert').textContent)
      .toBe('分卷移动未确认，请先重新读取目录，核对实际顺序后再操作。'))
    expect(onVolumeChanged).toHaveBeenCalledTimes(1)
  })
})

describe('VolumeOutlineCard 删除分卷', () => {
  it('确认框取消时不发请求', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { onVolumeChanged } = mount()
    fireEvent.click(screen.getByTitle('删除本卷'))
    await Promise.resolve()
    expect(window.confirm).toHaveBeenCalledWith('确定删除 《第一卷》 及其所有章节吗？此操作不可逆。')
    expect(apiFetch).not.toHaveBeenCalled()
    expect(onVolumeChanged).not.toHaveBeenCalled()
  })

  it('确认后 DELETE 并通知父级', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.mocked(apiFetch).mockResolvedValue({})
    const { onVolumeChanged } = mount()
    fireEvent.click(screen.getByTitle('删除本卷'))
    await waitFor(() => expect(onVolumeChanged).toHaveBeenCalledTimes(1))
    expect(apiFetch).toHaveBeenCalledWith('/api/projects/p1/volumes/v1', { method: 'DELETE' })
  })

  it('删除失败时提示"未确认",并仍通知父级重新读取目录', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.mocked(apiFetch).mockRejectedValue(new Error('boom'))
    const { onVolumeChanged } = mount()
    fireEvent.click(screen.getByTitle('删除本卷'))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('分卷删除未确认，请重新读取目录核对。'))
    expect(onVolumeChanged).toHaveBeenCalledTimes(1)
  })
})
