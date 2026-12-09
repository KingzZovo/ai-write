// 工作区侧栏与"正文生成"闸门用到的派生状态。都是无副作用的纯函数,从 DesktopWorkspace 主函数里原样抽出。

import type { Chapter } from '@/stores/projectStore'

// 章节按状态计数,字数优先取后端字段 word_count,缺失时回退到 store 里的 wordCount。
export function summarizeChapters(chapters: Chapter[]) {
  return {
    completed: chapters.filter((c) => c.status === 'completed').length,
    review: chapters.filter((c) => c.status === 'needs_review').length,
    draft: chapters.filter((c) => c.status === 'draft').length,
    totalWords: chapters.reduce(
      (sum, chapter) => sum + Number(chapter.word_count ?? chapter.wordCount ?? 0),
      0,
    ),
    withOutlines: chapters.filter((c) => Boolean(c.outline_json)).length,
  }
}

export interface OutlineReadinessTextInput {
  hasSelectedChapter: boolean
  loading: boolean
  // 当前章的大纲链路是否完整;读取失败或尚未读取时为 false。
  ready: boolean
  // 编辑器草稿会话是否允许发起生成(有未保存改动或会话缺失时为 false)。
  draftCanGenerate: boolean
  // 正文超过阈值才算"已有正文",阈值由调用方判定,这里只负责措辞。
  hasContent: boolean
  contentChars: number
  blockMessage?: string | null
}

export function describeOutlineReadiness(input: OutlineReadinessTextInput): string {
  if (!input.hasSelectedChapter) return '先选中一章，再看这章的链路状态。'
  if (input.loading) return '正在检查大纲链路...'
  if (!input.ready) return input.blockMessage || '大纲链路未完成。'
  if (!input.draftCanGenerate) return '链路完整，请先保存或核对当前稿件。'
  if (input.hasContent) {
    return `本章已有正文（${input.contentChars.toLocaleString()} 字）。大纲链路完整，可在下方重新生成（将覆盖当前内容）。`
  }
  return '链路完整，可生成正文。'
}

export type DraftGateTone = 'gray' | 'red' | 'green' | 'amber'

// 正式生成前的闸门:有待复核章节时一律拦住,其次看三层大纲是否齐备。
export function describeDraftGate(input: {
  hasSelectedChapter: boolean
  reviewChapters: number
  canonReady: boolean
}): { tone: DraftGateTone; text: string } {
  if (!input.hasSelectedChapter) return { tone: 'gray', text: '未选章节' }
  if (input.reviewChapters > 0) return { tone: 'red', text: `${input.reviewChapters} 章需复核` }
  if (input.canonReady) return { tone: 'green', text: '可进入正式生成' }
  return { tone: 'amber', text: '大纲链路未齐' }
}

// 就绪报告只对读取它时的那个项目和那一章有效;切章或切项目后,旧报告必须当作不存在。
export function readinessFor<T extends { project_id: string; chapter_id?: string | null }>(
  report: T | null,
  projectId: string | undefined,
  chapterId: string | null,
): T | null {
  return report && report.project_id === projectId && report.chapter_id === chapterId ? report : null
}
