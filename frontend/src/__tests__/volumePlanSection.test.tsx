import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { VolumePlanSection } from '@/components/workspace/VolumePlanSection'
import { apiFetch } from '@/lib/api'
import type { VolumePlanItem } from '@/lib/projectOutlineState'

vi.mock('@/lib/api', () => ({ apiFetch: vi.fn() }))

const plan: VolumePlanItem[] = [
  { idx: 1, title: '起', theme: '主题甲', core_conflict: '冲突甲', est_chapters: 100 },
  { idx: 2, title: '承', theme: '', core_conflict: '', est_chapters: 50 },
]

type Props = Parameters<typeof VolumePlanSection>[0]

function mount(patch: Partial<Props> = {}) {
  const onPlanChange = vi.fn()
  const onSaved = vi.fn()
  render(<VolumePlanSection
    volumePlan={plan} outlinePreview="书纲正文" projectId="p1" bookOutlineId="b1"
    existingVolumeCount={0} onPlanChange={onPlanChange} onSaved={onSaved} {...patch} />)
  return { onPlanChange, onSaved }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

describe('VolumePlanSection 只读展示', () => {
  it('标题行写出总卷数与各卷预估章数之和', () => {
    mount()
    expect(screen.getByText('共 2 卷，共 150 章')).toBeTruthy()
  })

  it('每卷显示卷序号、卷名、章数;有主题和冲突时一并显示,没有时不显示', () => {
    mount()
    expect(screen.getByText('第1卷 起')).toBeTruthy()
    expect(screen.getByText('(100章)')).toBeTruthy()
    expect(screen.getByText(/主题甲/)).toBeTruthy()
    expect(screen.getByText('冲突: 冲突甲')).toBeTruthy()
    expect(screen.getByText('第2卷 承')).toBeTruthy()
    expect(screen.getAllByText(/^冲突:/)).toHaveLength(1)
  })

  it('预估章数缺失(0)的卷不影响合计', () => {
    mount({ volumePlan: [{ ...plan[0], est_chapters: 0 }, plan[1]] })
    expect(screen.getByText('共 2 卷，共 50 章')).toBeTruthy()
  })
})

describe('VolumePlanSection 编辑态', () => {
  it('点击"编辑"后出现卷名与章数输入框以及保存、取消按钮', () => {
    mount()
    fireEvent.click(screen.getByText('✎ 编辑'))
    expect(screen.getAllByPlaceholderText('卷名')).toHaveLength(2)
    expect(screen.getAllByRole('spinbutton')).toHaveLength(2)
    expect(screen.getByText('保存')).toBeTruthy()
    expect(screen.getByText('取消')).toBeTruthy()
    expect(screen.queryByText('✎ 编辑')).toBeNull()
    expect(screen.getByText('主题: 主题甲')).toBeTruthy()
  })

  it('改卷名时把整份新规划(只改这一卷)交给 onPlanChange', () => {
    const { onPlanChange } = mount()
    fireEvent.click(screen.getByText('✎ 编辑'))
    fireEvent.change(screen.getAllByPlaceholderText('卷名')[1], { target: { value: '承新' } })
    expect(onPlanChange).toHaveBeenCalledWith([plan[0], { ...plan[1], title: '承新' }])
  })

  it('改章数时转成整数;清空或非法输入按 0 处理', () => {
    const { onPlanChange } = mount()
    fireEvent.click(screen.getByText('✎ 编辑'))
    const [first, second] = screen.getAllByRole('spinbutton')
    fireEvent.change(first, { target: { value: '120' } })
    expect(onPlanChange).toHaveBeenLastCalledWith([{ ...plan[0], est_chapters: 120 }, plan[1]])
    fireEvent.change(second, { target: { value: '' } })
    expect(onPlanChange).toHaveBeenLastCalledWith([plan[0], { ...plan[1], est_chapters: 0 }])
  })

  it('取消只退出编辑态,不发请求', () => {
    mount()
    fireEvent.click(screen.getByText('✎ 编辑'))
    fireEvent.click(screen.getByText('取消'))
    expect(apiFetch).not.toHaveBeenCalled()
    expect(screen.getByText('✎ 编辑')).toBeTruthy()
  })
})

describe('VolumePlanSection 保存', () => {
  it('PATCH 到书纲的 volume-plan 接口,成功后回报卷数并退出编辑态', async () => {
    vi.mocked(apiFetch).mockResolvedValue({})
    const { onSaved } = mount()
    fireEvent.click(screen.getByText('✎ 编辑'))
    fireEvent.click(screen.getByText('保存'))
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(2))
    expect(apiFetch).toHaveBeenCalledWith('/api/projects/p1/outlines/b1/volume-plan', {
      method: 'PATCH', body: JSON.stringify({ volume_plan: plan }),
    })
    expect(await screen.findByText('✎ 编辑')).toBeTruthy()
  })

  it('还没有分卷时提示点"生成分卷大纲"开始', async () => {
    vi.mocked(apiFetch).mockResolvedValue({})
    mount({ existingVolumeCount: 0 })
    fireEvent.click(screen.getByText('✎ 编辑'))
    fireEvent.click(screen.getByText('保存'))
    expect(await screen.findByText('卷规划已保存。点 “生成分卷大纲” 开始创建。')).toBeTruthy()
  })

  it('已有分卷时提示可能过期,并写出已有分卷数', async () => {
    vi.mocked(apiFetch).mockResolvedValue({})
    mount({ existingVolumeCount: 3 })
    fireEvent.click(screen.getByText('✎ 编辑'))
    fireEvent.click(screen.getByText('保存'))
    expect(await screen.findByText(/检测到已生成 3 个分卷大纲/)).toBeTruthy()
  })

  it('请求挂起期间按钮显示"保存中..."并禁用,完成后恢复', async () => {
    let finish: (value: unknown) => void = () => {}
    vi.mocked(apiFetch).mockReturnValue(new Promise((resolve) => { finish = resolve }))
    mount()
    fireEvent.click(screen.getByText('✎ 编辑'))
    fireEvent.click(screen.getByText('保存'))
    const saving = await screen.findByText('保存中...')
    expect((saving as HTMLButtonElement).disabled).toBe(true)
    finish({})
    expect(await screen.findByText('✎ 编辑')).toBeTruthy()
  })

  it('保存失败时提示重试,不回报卷数,同样退出编辑态', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(apiFetch).mockRejectedValue(new Error('boom'))
    const { onSaved } = mount()
    fireEvent.click(screen.getByText('✎ 编辑'))
    fireEvent.click(screen.getByText('保存'))
    expect(await screen.findByText('保存失败，请重试。')).toBeTruthy()
    expect(onSaved).not.toHaveBeenCalled()
    expect(screen.getByText('✎ 编辑')).toBeTruthy()
  })

  it.each([
    ['没有项目 id', { projectId: undefined }],
    ['没有书纲 id', { bookOutlineId: null }],
  ])('%s时点保存只退出编辑态,不发请求也不提示', async (_name, patch) => {
    const { onSaved } = mount(patch as Partial<Props>)
    fireEvent.click(screen.getByText('✎ 编辑'))
    fireEvent.click(screen.getByText('保存'))
    expect(await screen.findByText('✎ 编辑')).toBeTruthy()
    expect(apiFetch).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
    expect(screen.queryByText('关闭')).toBeNull()
  })

  it('点击提示条的"关闭"后提示消失', async () => {
    vi.mocked(apiFetch).mockResolvedValue({})
    mount()
    fireEvent.click(screen.getByText('✎ 编辑'))
    fireEvent.click(screen.getByText('保存'))
    await screen.findByText(/卷规划已保存/)
    fireEvent.click(screen.getByText('关闭'))
    expect(screen.queryByText(/卷规划已保存/)).toBeNull()
  })
})

describe('VolumePlanSection 没有结构化卷规划', () => {
  it('规划为 null 且有书纲文本时,显示兜底提醒和探测到的卷数', () => {
    mount({ volumePlan: null, outlinePreview: '第1卷 起\n第2卷 承' })
    expect(screen.getByText('⚠ AI 未输出结构化卷规划')).toBeTruthy()
    expect(screen.getByText('(探测到 2 卷，已作为 fallback)')).toBeTruthy()
    expect(screen.queryByText('✎ 编辑')).toBeNull()
  })

  it('规划为空数组与 null 一样处理', () => {
    mount({ volumePlan: [], outlinePreview: '第1卷 起' })
    expect(screen.getByText('⚠ AI 未输出结构化卷规划')).toBeTruthy()
  })

  it('书纲文本里也识别不出卷数时,提醒里按 3 卷显示', () => {
    mount({ volumePlan: null, outlinePreview: '没有分卷信息' })
    expect(screen.getByText('(探测到 3 卷，已作为 fallback)')).toBeTruthy()
  })

  it('没有书纲文本时不显示兜底提醒', () => {
    mount({ volumePlan: null, outlinePreview: '' })
    expect(screen.queryByText('⚠ AI 未输出结构化卷规划')).toBeNull()
  })

  it('有结构化卷规划时不显示兜底提醒', () => {
    mount()
    expect(screen.queryByText('⚠ AI 未输出结构化卷规划')).toBeNull()
  })
})
