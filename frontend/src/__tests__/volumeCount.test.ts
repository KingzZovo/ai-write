import { describe, expect, it } from 'vitest'
import { detectVolumeCount, resolveVolumeCount } from '@/lib/volumeCount'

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

describe('resolveVolumeCount', () => {
  const outlineText = '第1卷 起\n第2卷 承'

  it('作者手填的卷数优先,忽略分卷计划和书纲文本,首尾空白会被去掉', () => {
    expect(resolveVolumeCount({ typed: ' 5 ', planLength: 3, outlineText }))
      .toEqual({ ok: true, count: 5, progress: '准备生成 5 卷大纲...' })
  })

  it.each(['0', '-1', '2.5', 'abc', '1e1x'])('手填 %s 不是大于 0 的整数时报错', (typed) => {
    expect(resolveVolumeCount({ typed, planLength: 3, outlineText }))
      .toEqual({ ok: false, message: '卷数必须是大于 0 的整数。' })
  })

  it('留空时取结构化分卷计划的长度', () => {
    expect(resolveVolumeCount({ typed: '   ', planLength: 4, outlineText }))
      .toEqual({ ok: true, count: 4, progress: '已从大纲识别 4 卷，开始生成...' })
  })

  it('留空且没有分卷计划(缺失或长度为 0)时,从书纲文本推断', () => {
    const expected = { ok: true, count: 2, progress: '已从大纲识别 2 卷，开始生成...' }
    expect(resolveVolumeCount({ typed: '', planLength: undefined, outlineText })).toEqual(expected)
    expect(resolveVolumeCount({ typed: '', planLength: 0, outlineText })).toEqual(expected)
  })

  it('留空且两处都识别不出卷数时,提示填写总卷数', () => {
    expect(resolveVolumeCount({ typed: '', planLength: undefined, outlineText: '没有分卷信息' }))
      .toEqual({ ok: false, message: '未能识别分卷计划，请填写总卷数。' })
  })
})
