'use client'

import type { ComponentProps } from 'react'
import { OutlineTree } from '@/components/outline/OutlineTree'
import { GenerationSubmissionNotice } from '@/components/workspace/GenerationSubmissionNotice'
import { StatusPill, WorkbenchMetric } from '@/components/workspace/WorkbenchWidgets'

// 桌面工作区左侧栏:返回入口、作品标题与大纲统计、卷/章目录、新建分卷。
// 只负责布局;选中章节、打开大纲编辑器等状态变更都由父级经回调完成。
export function WorkspaceSidebar({
  projectId,
  title,
  volumeCount,
  chapterCount,
  completedChapters,
  hasBookOutline,
  volumeOutlineCount,
  chaptersWithOutlines,
  onBack,
  onCreateVolume,
  tree,
}: {
  projectId: string | undefined
  title: string | undefined
  volumeCount: number
  chapterCount: number
  completedChapters: number
  hasBookOutline: boolean
  volumeOutlineCount: number
  chaptersWithOutlines: number
  onBack: () => void
  onCreateVolume: () => void
  // 目录树的其余属性原样透传,projectId 由本组件统一给。
  tree: Omit<ComponentProps<typeof OutlineTree>, 'projectId'>
}) {
  return (
    <div className="flex flex-col h-full">
      {/* ---- Header: back to project list + current title ---- */}
      <div className="p-4 border-b border-gray-200">
        <button
          onClick={onBack}
          className="flex items-center gap-1 text-xs text-gray-500 transition-colors duration-150 hover:text-gray-900 mb-2"
        >
          <span>←</span>
          <span>返回项目列表</span>
        </button>
        <h2 className="text-lg font-semibold text-gray-900 truncate">
          {title || 'AI Write'}
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <WorkbenchMetric label="卷册" value={volumeCount} hint="分卷大纲" />
          <WorkbenchMetric label="章节" value={chapterCount} hint={`${completedChapters} 完成`} />
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <StatusPill tone={hasBookOutline ? 'green' : 'amber'}>全书大纲</StatusPill>
          <StatusPill tone={volumeOutlineCount > 0 ? 'green' : 'amber'}>{volumeOutlineCount} 个分卷</StatusPill>
          <StatusPill tone={chaptersWithOutlines > 0 ? 'green' : 'amber'}>{chaptersWithOutlines} 个细纲</StatusPill>
        </div>
        {projectId && <div className="mt-3"><GenerationSubmissionNotice projectId={projectId} /></div>}
      </div>

      {/* ---- Volume/Chapter tree ---- */}
      <div className="flex-1 overflow-y-auto">
        <div className="p-3">
          <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
            卷 / 章节
          </h3>
          <OutlineTree {...tree} projectId={projectId || ''} />
          {/* PR-WS-CHAPTER-MGMT: append a volume at the end */}
          {projectId && (
            <button
              type="button"
              onClick={onCreateVolume}
              className="mt-2 w-full rounded-md border border-dashed border-gray-300 px-3 py-1.5 text-xs text-gray-500 transition-colors duration-150 hover:border-gray-400 hover:bg-gray-50 hover:text-gray-700"
            >
              + 新建分卷
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
