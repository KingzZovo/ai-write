// 作品加载完成后,由已保存的书纲、卷纲与分卷推导工作区的界面状态。
// 都是无副作用的纯函数,从 DesktopWorkspace.loadProjectData 里原样抽出。

import { outlineText, type BookOutline } from '@/lib/bookOutline'
import { selectVolumeOutlines } from '@/lib/volumeOutlineSelection'

export type VolumePlanItem = {
  idx: number
  title: string
  theme: string
  core_conflict: string
  est_chapters: number
}

export interface BookOutlineView {
  preview: string
  confirmedId: string | null
  data: Record<string, unknown> | null
  id: string | null
  // 书纲里的分卷计划与对应的"总卷数"输入框初值;没有书纲时为 null,表示不动现有的分卷计划。
  volumePlan: { items: VolumePlanItem[]; countInput: string } | null
}

export function bookOutlineView(bookOutline: BookOutline | null): BookOutlineView {
  if (!bookOutline) return { preview: '', confirmedId: null, data: null, id: null, volumePlan: null }
  const data = bookOutline.content_json as Record<string, unknown> | null
  const items = Array.isArray(data?.volume_plan) ? (data.volume_plan as VolumePlanItem[]) : []
  return {
    preview: outlineText(data || {}),
    confirmedId: bookOutline.is_confirmed ? bookOutline.id : null,
    data,
    id: bookOutline.id,
    volumePlan: { items, countInput: items.length ? String(items.length) : '' },
  }
}

// 按分卷序号建立"卷纲内容"与"卷纲 id"两份索引。每卷只取经 selectVolumeOutlines 选出的那一份卷纲。
export function indexVolumeOutlines<T extends BookOutline>(
  outlines: T[],
  volumes: { id: string; volume_idx: number }[],
): { contents: Record<number, Record<string, unknown>>; ids: Record<number, string> } {
  const contents: Record<number, Record<string, unknown>> = {}
  const ids: Record<number, string> = {}
  const selected = selectVolumeOutlines(outlines, volumes)
  for (const volume of volumes) {
    const outline = selected[volume.id]
    if (!outline) continue
    contents[volume.volume_idx] = outline.content_json
    ids[volume.volume_idx] = outline.id
  }
  return { contents, ids }
}

export type LoadedView = { view: 'editor' } | { view: 'wizard'; step: 1 | 2 }

// 已有分卷就进编辑器;否则进向导:书纲已确认从第 2 步(分卷)开始,其余从第 1 步开始。
export function chooseLoadedView(volumeCount: number, bookOutline: { is_confirmed: number } | null): LoadedView {
  if (volumeCount > 0) return { view: 'editor' }
  return { view: 'wizard', step: bookOutline?.is_confirmed ? 2 : 1 }
}
