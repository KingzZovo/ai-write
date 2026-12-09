import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { WritingHubHeader } from '@/components/workspace/WritingHubHeader'

type Props = Parameters<typeof WritingHubHeader>[0]

function mount(patch: Partial<Props> = {}) {
  return render(<WritingHubHeader
    gateTone="green" gateText="可进入正式生成" chapterLabel="第一卷 / 开端" hasBookOutline
    totalWords={123456} completedChapters={45} chapterCount={123} memoryLayers={7} pendingChapters={9}
    {...patch} />)
}

afterEach(() => cleanup())

describe('WritingHubHeader 标题与闸门', () => {
  it('显示"写作中枢"标题和草稿闸门文案', () => {
    mount()
    expect(screen.getByRole('heading', { name: '写作中枢' })).toBeTruthy()
    expect(screen.getByText('草稿闸门：可进入正式生成')).toBeTruthy()
  })

  it('闸门胶囊的配色跟随 gateTone', () => {
    mount({ gateTone: 'red', gateText: '3 章需复核' })
    expect(screen.getByText('草稿闸门：3 章需复核').className).toContain('bg-red-50')
  })
})

describe('WritingHubHeader 位置说明', () => {
  it('已选中章节时显示"分卷 / 章名"', () => {
    mount({ chapterLabel: '第二卷 / 转折' })
    expect(screen.getByText('第二卷 / 转折')).toBeTruthy()
  })

  it('没选章节但有全书大纲时提示可从左侧打开', () => {
    mount({ chapterLabel: null, hasBookOutline: true })
    expect(screen.getByText('全书大纲、分卷大纲和章节细纲已接入目录，可从左侧打开。')).toBeTruthy()
  })

  it('没选章节也没有全书大纲时引导先建立全书大纲', () => {
    mount({ chapterLabel: null, hasBookOutline: false })
    expect(screen.getByText('先建立全书大纲，再拆分分卷和章节细纲。')).toBeTruthy()
  })

  it('章节标签优先于大纲引导语,即使没有全书大纲', () => {
    mount({ chapterLabel: '未分卷 / 草稿', hasBookOutline: false })
    expect(screen.getByText('未分卷 / 草稿')).toBeTruthy()
    expect(screen.queryByText('先建立全书大纲，再拆分分卷和章节细纲。')).toBeNull()
  })
})

describe('WritingHubHeader 指标', () => {
  it('总字数换算成 k 并保留一位小数', () => {
    mount({ totalWords: 123456 })
    expect(screen.getByText('123.5k')).toBeTruthy()
  })

  it('字数为 0 时显示 0.0k', () => {
    mount({ totalWords: 0 })
    expect(screen.getByText('0.0k')).toBeTruthy()
  })

  it('完成章数带出总章数提示,记忆层与待处理显示各自数值', () => {
    mount()
    expect(screen.getByText('45')).toBeTruthy()
    expect(screen.getByText('123 章')).toBeTruthy()
    expect(screen.getByText('7')).toBeTruthy()
    expect(screen.getByText('9')).toBeTruthy()
  })

  it('四个指标的标签齐全', () => {
    mount()
    for (const label of ['总字数', '完成', '记忆层', '待处理']) expect(screen.getByText(label)).toBeTruthy()
  })
})
