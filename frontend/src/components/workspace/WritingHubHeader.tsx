'use client'

import { PenLine } from 'lucide-react'
import { StatusPill, WorkbenchMetric } from '@/components/workspace/WorkbenchWidgets'
import type { DraftGateTone } from '@/lib/workspaceStatus'

// 编辑区顶部的"写作中枢"头部:草稿闸门、当前位置说明与四个全书指标。纯展示,所有数值由父级算好传入。
export function WritingHubHeader({
  gateTone,
  gateText,
  chapterLabel,
  hasBookOutline,
  totalWords,
  completedChapters,
  chapterCount,
  memoryLayers,
  pendingChapters,
}: {
  gateTone: DraftGateTone
  gateText: string
  // 已选中章节时的"分卷 / 章名";没选章节时为 null,改显示大纲引导语。
  chapterLabel: string | null
  hasBookOutline: boolean
  totalWords: number
  completedChapters: number
  chapterCount: number
  memoryLayers: number
  // 草稿与待复核章节之和。
  pendingChapters: number
}) {
  return (
    <div className="border-b border-gray-200 bg-white px-6 py-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <PenLine className="h-4 w-4 text-gray-500" />
            <h1 className="truncate text-base font-semibold text-gray-950">写作中枢</h1>
            <StatusPill tone={gateTone}>草稿闸门：{gateText}</StatusPill>
          </div>
          <p className="mt-1 truncate text-xs text-gray-500">
            {chapterLabel
              ?? (hasBookOutline
                ? '全书大纲、分卷大纲和章节细纲已接入目录，可从左侧打开。'
                : '先建立全书大纲，再拆分分卷和章节细纲。')}
          </p>
        </div>
        <div className="grid w-[420px] grid-cols-4 gap-2">
          <WorkbenchMetric label="总字数" value={`${(totalWords / 1000).toFixed(1)}k`} hint="正式正文" />
          <WorkbenchMetric label="完成" value={completedChapters} hint={`${chapterCount} 章`} />
          <WorkbenchMetric label="记忆层" value={memoryLayers} hint="大纲/细纲" />
          <WorkbenchMetric label="待处理" value={pendingChapters} hint="草稿/复核" />
        </div>
      </div>
    </div>
  )
}
