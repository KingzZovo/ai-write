'use client'

import dynamic from 'next/dynamic'
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Database,
  GitBranch,
  History,
  ListChecks,
  Network,
  Search,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { DrawerLinkButton, WorkbenchCard, WorkbenchMetric } from '@/components/workspace/WorkbenchWidgets'

// 右侧长篇工作台里"审查中心 / 记忆中心 / 图谱洞察"三个标签页的内容。
// 都是只读展示加"打开抽屉"入口;抽屉由父级管理,这里只通过 onOpenDrawer 请求打开。
const EvaluationPanel = dynamic(() => import('@/components/panels/EvaluationPanel').then(m => ({ default: m.EvaluationPanel })), { ssr: false })
const CheckerDashboard = dynamic(() => import('@/components/panels/CheckerDashboard').then(m => ({ default: m.CheckerDashboard })), { ssr: false })
const AntiAIPanel = dynamic(() => import('@/components/panels/AntiAIPanel').then(m => ({ default: m.AntiAIPanel })), { ssr: false })
const VersionPanel = dynamic(() => import('@/components/panels/VersionPanel').then(m => ({ default: m.VersionPanel })), { ssr: false })
const CascadeTasksPanel = dynamic(() => import('@/components/panels/CascadeTasksPanel').then(m => ({ default: m.CascadeTasksPanel })), { ssr: false })

export function ReviewTab({
  projectId,
  selectedChapterId,
  completedChapters,
  draftChapters,
  reviewChapters,
}: {
  projectId: string | undefined
  selectedChapterId: string | null
  completedChapters: number
  draftChapters: number
  reviewChapters: number
}) {
  return (
    <>
      <WorkbenchCard title="审查中心" icon={ShieldCheck}>
        <div className="grid grid-cols-3 gap-2">
          <WorkbenchMetric label="完成" value={completedChapters} />
          <WorkbenchMetric label="草稿" value={draftChapters} />
          <WorkbenchMetric label="复核" value={reviewChapters} />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-gray-500">
          当前审查优先覆盖章节质量、机械写法、去 AI 味、版本回滚和级联影响。
        </p>
      </WorkbenchCard>

      {selectedChapterId ? (
        <>
          <WorkbenchCard title="质量评估" icon={ClipboardCheck}>
            <EvaluationPanel chapterId={selectedChapterId} />
          </WorkbenchCard>
          <WorkbenchCard title="质量检查详情" icon={ListChecks}>
            <CheckerDashboard chapterId={selectedChapterId} />
          </WorkbenchCard>
          <WorkbenchCard title="去 AI 味检查" icon={AlertTriangle}>
            <AntiAIPanel chapterId={selectedChapterId} />
          </WorkbenchCard>
          <WorkbenchCard title="版本历史" icon={History}>
            <VersionPanel chapterId={selectedChapterId} />
          </WorkbenchCard>
        </>
      ) : (
        <WorkbenchCard title="未选章节" icon={AlertTriangle}>
          <p className="text-xs leading-relaxed text-gray-500">
            先从左侧目录选中章节，再运行章节审查、去 AI 味检查和版本对比。
          </p>
        </WorkbenchCard>
      )}

      {projectId && (
        <WorkbenchCard title="级联任务" icon={GitBranch}>
          <CascadeTasksPanel
            projectId={projectId}
            chapterId={selectedChapterId || undefined}
          />
        </WorkbenchCard>
      )}
    </>
  )
}

export function MemoryTab({
  hasBookOutline,
  volumeOutlineCount,
  chaptersWithOutlines,
  totalWords,
  onOpenDrawer,
}: {
  hasBookOutline: boolean
  volumeOutlineCount: number
  chaptersWithOutlines: number
  totalWords: number
  onOpenDrawer: (panel: string) => void
}) {
  return (
    <>
      <WorkbenchCard title="记忆中心" icon={Brain}>
        <div className="grid grid-cols-2 gap-2">
          <WorkbenchMetric label="全书 Canon" value={hasBookOutline ? '已接入' : '缺失'} />
          <WorkbenchMetric label="分卷记忆" value={volumeOutlineCount} />
          <WorkbenchMetric label="章节快照" value={chaptersWithOutlines} />
          <WorkbenchMetric label="总字数" value={totalWords.toLocaleString()} />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-gray-500">
          生成前优先读取全书大纲、当前卷大纲、本章细纲、上一章状态和已沉淀章节信息。
        </p>
      </WorkbenchCard>
      <WorkbenchCard title="设定与角色" icon={Users}>
        <div className="space-y-2">
          <DrawerLinkButton
            label="设定集"
            icon={Settings}
            hint="维护世界规则、角色资料和不可违背设定。"
            onClick={() => onOpenDrawer('settings')}
          />
          <DrawerLinkButton
            label="角色关系"
            icon={Users}
            hint="查看角色档案、状态与关系变化。"
            onClick={() => onOpenDrawer('relationship')}
          />
          <DrawerLinkButton
            label="人物认知"
            icon={Brain}
            hint="核对谁在何时知情，查看原文依据并处理提取失败。"
            onClick={() => onOpenDrawer('cognition')}
          />
        </div>
      </WorkbenchCard>
      <WorkbenchCard title="伏笔与剧情线" icon={Database}>
        <div className="space-y-2">
          <DrawerLinkButton
            label="伏笔追踪"
            icon={Search}
            hint="检查新增、推进、回收和长期未处理的伏笔债务。"
            onClick={() => onOpenDrawer('foreshadow')}
          />
          <DrawerLinkButton
            label="三线平衡"
            icon={GitBranch}
            hint="观察主线、任务线和情绪线是否断档。"
            onClick={() => onOpenDrawer('strand')}
          />
        </div>
      </WorkbenchCard>
    </>
  )
}

export function GraphTab({
  projectId,
  completedChapters,
  chaptersWithOutlines,
  onOpenDrawer,
}: {
  projectId: string | undefined
  completedChapters: number
  chaptersWithOutlines: number
  onOpenDrawer: (panel: string) => void
}) {
  return (
    <>
      <WorkbenchCard title="图谱洞察" icon={Network}>
        <div className="space-y-2 text-xs text-gray-600">
          <div className="grid grid-cols-2 gap-2">
            <WorkbenchMetric label="角色" value="关系面板" hint="当前入口" />
            <WorkbenchMetric label="线索" value="伏笔追踪" hint="债务面板" />
          </div>
          {/* PR-WS-GRAPH: link out to the standalone relationship graph page */}
          {projectId && (
            <a
              href={`/relationship-graph?id=${projectId}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-md border border-gray-900 bg-gray-900 px-2.5 py-2 text-xs font-medium text-white shadow-sm transition-all duration-150 hover:bg-gray-800 motion-safe:active:scale-[0.98]"
            >
              <Network className="h-3.5 w-3.5" />
              打开独立关系图页面 ↗
            </a>
          )}
          <p className="rounded-md bg-gray-50 px-2.5 py-2 leading-relaxed">
            关系图基于已沉淀的角色与关系数据；下方入口继续提供角色、伏笔和剧情线视图。
          </p>
        </div>
      </WorkbenchCard>
      <WorkbenchCard title="探索入口" icon={Search}>
        <div className="space-y-2">
          <DrawerLinkButton
            label="角色关系网络"
            icon={Users}
            hint="追踪角色、任务、认知和关系变化。"
            onClick={() => onOpenDrawer('relationship')}
          />
          <DrawerLinkButton
            label="伏笔关联"
            icon={Database}
            hint="从伏笔债务回看涉及章节与角色。"
            onClick={() => onOpenDrawer('foreshadow')}
          />
          <DrawerLinkButton
            label="剧情线平衡"
            icon={GitBranch}
            hint="查看长期剧情推进是否偏科。"
            onClick={() => onOpenDrawer('strand')}
          />
        </div>
      </WorkbenchCard>
      <WorkbenchCard title="正式记忆状态" icon={CheckCircle2}>
        <p className="text-xs leading-relaxed text-gray-500">
          当前项目已有 {completedChapters} 章完成、{chaptersWithOutlines} 章细纲。
          图谱和检索入口只展示已确认或已沉淀的信息，避免草稿污染后续生成。
        </p>
      </WorkbenchCard>
    </>
  )
}
