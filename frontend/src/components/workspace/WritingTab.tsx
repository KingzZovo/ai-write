'use client'

import type { ComponentProps } from 'react'
import dynamic from 'next/dynamic'
import { BookOpen, ClipboardCheck, FileCheck2, ListChecks, Sparkles } from 'lucide-react'
import { GeneratePanel } from '@/components/panels/GeneratePanel'
import { TaskQueuePanel } from '@/components/workspace/TaskQueuePanel'
import { DrawerLinkButton, StatusPill, WorkbenchCard } from '@/components/workspace/WorkbenchWidgets'

const WritingGuidePanel = dynamic(() => import('@/components/panels/WritingGuidePanel').then(m => ({ default: m.WritingGuidePanel })), { ssr: false })

// 右侧长篇工作台"写作中枢"标签页:草稿闸门、生成设置、弧进度入口、后台任务队列、写作指南。
// 生成与队列的行为都由父级经回调完成,抽屉同样由父级管理,这里只请求打开。
export function WritingTab({
  hasBookOutline,
  hasVolumeOutline,
  hasChapterOutline,
  generatePanel,
  taskQueue,
  queueError,
  onRefreshQueue,
  guideProjectId,
  onOpenDrawer,
}: {
  hasBookOutline: boolean
  hasVolumeOutline: boolean
  hasChapterOutline: boolean
  generatePanel: ComponentProps<typeof GeneratePanel>
  taskQueue: ComponentProps<typeof TaskQueuePanel>
  queueError: string | null
  onRefreshQueue: () => unknown
  guideProjectId: string | null
  onOpenDrawer: (panel: string) => void
}) {
  return (
    <>
      <WorkbenchCard title="草稿闸门" icon={FileCheck2}>
        <div className="space-y-2 text-xs text-gray-600">
          <div className="flex items-center justify-between">
            <span>全书大纲</span>
            <StatusPill tone={hasBookOutline ? 'green' : 'amber'}>
              {hasBookOutline ? '已确认' : '缺失'}
            </StatusPill>
          </div>
          <div className="flex items-center justify-between">
            <span>当前卷大纲</span>
            <StatusPill tone={hasVolumeOutline ? 'green' : 'amber'}>
              {hasVolumeOutline ? '已接入' : '缺失'}
            </StatusPill>
          </div>
          <div className="flex items-center justify-between">
            <span>本章细纲</span>
            <StatusPill tone={hasChapterOutline ? 'green' : 'amber'}>
              {hasChapterOutline ? '已接入' : '缺失'}
            </StatusPill>
          </div>
          <p className="rounded-md bg-gray-50 px-2.5 py-2 leading-relaxed">
            正文生成只作为草稿流入编辑区；章节链路完整后再进入正式保存和后续审查。
          </p>
        </div>
      </WorkbenchCard>

      <WorkbenchCard title="生成设置" icon={Sparkles}>
        <GeneratePanel {...generatePanel} />
      </WorkbenchCard>

      <WorkbenchCard title="弧进度" icon={ClipboardCheck}>
        <DrawerLinkButton label="审读与确认本弧" icon={ClipboardCheck}
          hint="核对具体保存稿，记录完成章节与后续方向。" onClick={() => onOpenDrawer('arc')} />
      </WorkbenchCard>

      {/* PR-WS-QUEUE: background generation tasks */}
      <WorkbenchCard title="任务队列" icon={ListChecks}>
        {queueError && <div className="mb-2 text-xs text-red-700"><p role="alert">{queueError}</p>
          <button type="button" onClick={() => void onRefreshQueue()} className="mt-1 text-blue-800">重新读取后台任务</button></div>}
        <TaskQueuePanel {...taskQueue} />
      </WorkbenchCard>

      <WorkbenchCard title="写作指南" icon={BookOpen}>
        <WritingGuidePanel projectId={guideProjectId} />
      </WorkbenchCard>
    </>
  )
}
