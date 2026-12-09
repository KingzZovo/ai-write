import { describe, expect, it } from 'vitest'
import { detectVolumeCount } from '@/lib/volumeCount'

describe('detectVolumeCount', () => {
  it('空文本或没有任何卷标记时返回 0', () => {
    expect(detectVolumeCount('')).toBe(0)
    expect(detectVolumeCount('这是一段没有分卷信息的书纲。')).toBe(0)
  })

  it('识别阿拉伯数字卷号(含空格写法)', () => {
    expect(detectVolumeCount('第1卷 起\n第 2 卷 承\n第3卷 合')).toBe(3)
  })

  it('识别英文 Volume / Vol. 写法', () => {
    expect(detectVolumeCount('Volume 1 开端\nVolume 2 发展\nVol. 3 结局')).toBe(3)
  })

  it('识别中文数字卷号,含十一、二十', () => {
    expect(detectVolumeCount('第一卷 第二卷 第十卷 第十一卷 第二十卷')).toBe(5)
  })

  it('同一卷的阿拉伯数字与中文数字写法只计一次', () => {
    expect(detectVolumeCount('第1卷 概述……后文又提到第一卷')).toBe(1)
  })

  it('"卷3"这种省略"第"的写法按卷号计数,而不是按最大卷号', () => {
    expect(detectVolumeCount('卷3')).toBe(1)
  })

  it('卷号超出 1~50 的阿拉伯数字被忽略', () => {
    expect(detectVolumeCount('第0卷 第51卷')).toBe(0)
  })

  it('不在对照表里的中文数字(如三十)被忽略', () => {
    expect(detectVolumeCount('第三十卷')).toBe(0)
  })

  it('前传/外传/番外/序卷/终章/终卷各自额外计 1,重复出现不累加', () => {
    expect(detectVolumeCount('前传 外传 番外')).toBe(3)
    expect(detectVolumeCount('番外 番外 番外')).toBe(1)
    expect(detectVolumeCount('第1卷 第2卷 终章')).toBe(3)
  })
})
