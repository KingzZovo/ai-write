// 从自由文本书纲里推断卷数。书纲没有结构化的 volume_plan 时,工作区用它做兜底。

const CN_NUM_MAP: Record<string, number> = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5,
  六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
  十一: 11, 十二: 12, 十三: 13, 十四: 14, 十五: 15,
  十六: 16, 十七: 17, 十八: 18, 十九: 19, 二十: 20,
}

export function detectVolumeCount(text: string): number {
  if (!text) return 0
  const indices = new Set<number>()

  // Arabic numerals: 第1卷, 第 2 卷, 卷3, Volume 4
  const arabicPatterns = [
    /第\s*(\d{1,2})\s*卷/g,
    /卷\s*(\d{1,2})/g,
    /Volume\s+(\d{1,2})/gi,
    /Vol\.?\s*(\d{1,2})/gi,
  ]
  for (const re of arabicPatterns) {
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) !== null) {
      const n = parseInt(m[1], 10)
      if (n >= 1 && n <= 50) indices.add(n)
    }
  }

  // Chinese numerals: 第一卷 ... 第二十卷
  const cnRe = /第([一二三四五六七八九十]{1,3})卷/g
  let m: RegExpExecArray | null
  while ((m = cnRe.exec(text)) !== null) {
    const n = CN_NUM_MAP[m[1]]
    if (n) indices.add(n)
  }

  // Non-numbered volumes: 前传/外传/番外/序卷/终章/终卷. Each unique keyword = +1
  const keywords = ['前传', '外传', '番外', '序卷', '终章', '终卷']
  let extras = 0
  for (const kw of keywords) {
    if (text.includes(kw)) extras += 1
  }

  if (indices.size === 0 && extras === 0) return 0
  return indices.size + extras
}

export type VolumeCountResolution =
  | { ok: true; count: number; progress: string }
  | { ok: false; message: string }

// 向导第二步的"总卷数"取值:作者手填优先;留空时取结构化分卷计划的长度,再退到从书纲文本推断。
export function resolveVolumeCount(input: {
  typed: string
  planLength: number | undefined
  outlineText: string
}): VolumeCountResolution {
  const trimmed = input.typed.trim()
  if (trimmed) {
    const parsed = Number(trimmed)
    if (!Number.isInteger(parsed) || parsed < 1) return { ok: false, message: '卷数必须是大于 0 的整数。' }
    return { ok: true, count: parsed, progress: `准备生成 ${parsed} 卷大纲...` }
  }
  const detected = input.planLength || detectVolumeCount(input.outlineText)
  if (detected < 1) return { ok: false, message: '未能识别分卷计划，请填写总卷数。' }
  return { ok: true, count: detected, progress: `已从大纲识别 ${detected} 卷，开始生成...` }
}
