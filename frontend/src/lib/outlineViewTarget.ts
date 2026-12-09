// 生成面板的"查看大纲"按钮点下去后,中间编辑区该打开哪一份大纲。
// 只做决策,不碰状态;DesktopWorkspace 按返回值去切换编辑器。

import type { OutlineEditTarget } from '@/components/outline/OutlineEditor'
import type { Chapter, Volume } from '@/stores/projectStore'

export interface OutlineViewContext {
  projectId: string | undefined
  chapters: Chapter[]
  volumes: Volume[]
  selectedChapterId: string | null
  bookOutlineId: string | null
  bookOutlineData: Record<string, unknown> | null
  volumeOutlineIds: Record<number, string>
  volumeOutlines: Record<number, Record<string, unknown>>
}

export type OutlineViewDecision =
  // 没有可打开的大纲,保持现状。
  | { kind: 'none' }
  // 目标分卷还没有卷纲:打开"新建卷纲"入口,而不是空编辑器。
  | { kind: 'new-volume-outline'; projectId: string; volumeId: string }
  | { kind: 'edit'; target: OutlineEditTarget }

const volumeIdxOf = (volume: Volume) => volume.volume_idx ?? volume.volumeIdx

export function resolveOutlineView(level: string, ctx: OutlineViewContext): OutlineViewDecision {
  if (level === 'book') return resolveBook(ctx)
  if (level === 'volume') return resolveVolume(ctx)
  if (level === 'chapter') return resolveChapter(ctx)
  return { kind: 'none' }
}

function resolveBook(ctx: OutlineViewContext): OutlineViewDecision {
  if (!ctx.bookOutlineId) return { kind: 'none' }
  return {
    kind: 'edit',
    target: {
      type: 'book',
      outlineId: ctx.bookOutlineId,
      initialJson: ctx.bookOutlineData,
      title: '全书大纲',
    },
  }
}

function resolveVolume(ctx: OutlineViewContext): OutlineViewDecision {
  const { projectId, chapters, volumes, selectedChapterId, volumeOutlineIds, volumeOutlines } = ctx
  // 优先看当前选中章所在的分卷;没选章时,只有一卷就用那一卷。
  const selected = chapters.find((c) => c.id === selectedChapterId)
  const selVolume = selected
    ? volumes.find((v) => v.id === (selected.volume_id ?? selected.volumeId))
    : null
  const emptyTarget = selVolume ?? (volumes.length === 1 ? volumes[0] : null)
  if (projectId !== undefined && emptyTarget && !volumeOutlineIds[volumeIdxOf(emptyTarget)]) {
    return { kind: 'new-volume-outline', projectId, volumeId: emptyTarget.id }
  }

  // 否则取当前卷的卷纲;当前卷没有卷纲时退到序号最小的已有卷纲。
  const preferredIdx = selVolume ? volumeIdxOf(selVolume) : null
  const idx =
    typeof preferredIdx === 'number' && volumeOutlineIds[preferredIdx]
      ? preferredIdx
      : Object.keys(volumeOutlineIds)
          .map(Number)
          .sort((a, b) => a - b)[0]
  if (idx === undefined || !volumeOutlineIds[idx]) return { kind: 'none' }
  const idxVolume = volumes.find((v) => volumeIdxOf(v) === idx)
  if (!idxVolume) return { kind: 'none' }
  return {
    kind: 'edit',
    target: {
      type: 'volume',
      volumeId: idxVolume.id,
      outlineId: volumeOutlineIds[idx],
      initialJson: volumeOutlines[idx] ?? null,
      title: `${idxVolume.title || `第${idx}卷`} · 分卷大纲`,
      volumeIdx: idx,
    },
  }
}

function resolveChapter(ctx: OutlineViewContext): OutlineViewDecision {
  const ch = ctx.chapters.find((c) => c.id === ctx.selectedChapterId)
  if (!ch) return { kind: 'none' }
  // 细纲在后端可能是对象,也可能是未结构化的纯文本。
  const oj = ch.outline_json as Record<string, unknown> | string | null | undefined
  return {
    kind: 'edit',
    target: {
      type: 'chapter',
      chapterId: ch.id,
      initialJson:
        typeof oj === 'object' && oj !== null
          ? oj
          : typeof oj === 'string'
            ? { raw_text: oj }
            : null,
      title: `${ch.title || ''} · 章节大纲`,
    },
  }
}
