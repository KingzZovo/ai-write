'use client'

import { useState } from 'react'
import { apiFetch } from '@/lib/api'
import type { VolumePlanItem } from '@/lib/projectOutlineState'
import { detectVolumeCount } from '@/lib/volumeCount'

// 大纲向导第 2 步里的卷规划区:AI 推荐的卷规划卡片(可编辑并保存)、保存结果提示,
// 以及模型没有输出结构化卷规划时的兜底提醒。编辑态、保存中、提示文案只在本区内部使用。
// 规划数组本身归父级持有(生成分卷时要读),这里通过 onPlanChange / onSaved 回写。
export function VolumePlanSection({
  volumePlan,
  outlinePreview,
  projectId,
  bookOutlineId,
  existingVolumeCount,
  onPlanChange,
  onSaved,
}: {
  volumePlan: VolumePlanItem[] | null
  outlinePreview: string
  projectId: string | undefined
  bookOutlineId: string | null
  // 已生成的分卷数:保存卷规划后据此提示是否需要重生分卷大纲。
  existingVolumeCount: number
  onPlanChange: (next: VolumePlanItem[]) => void
  // 保存成功后回报规划的卷数,父级用它同步"总卷数"输入框。
  onSaved: (volumeCount: number) => void
}) {
  const [editingPlan, setEditingPlan] = useState(false)
  const [savingPlan, setSavingPlan] = useState(false)
  const [planSaveNotice, setPlanSaveNotice] = useState<string | null>(null)

  return (
    <>
      {volumePlan && volumePlan.length > 0 && (
        <div className="mb-4 border border-blue-200 bg-blue-50 rounded-xl p-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-blue-900">📜 AI 推荐卷规划</span>
              <span className="text-xs text-blue-700">共 {volumePlan.length} 卷，共 {volumePlan.reduce((s, v) => s + (v.est_chapters || 0), 0)} 章</span>
            </div>
            {!editingPlan ? (
              <button
                type="button"
                onClick={() => setEditingPlan(true)}
                className="text-xs px-2 py-1 rounded bg-white text-blue-700 border border-blue-300 hover:bg-blue-100"
              >✎ 编辑</button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={savingPlan}
                  onClick={async () => {
                    if (!projectId || !bookOutlineId) {
                      setEditingPlan(false)
                      return
                    }
                    setSavingPlan(true)
                    try {
                      await apiFetch(
                        `/api/projects/${projectId}/outlines/${bookOutlineId}/volume-plan`,
                        { method: "PATCH", body: JSON.stringify({ volume_plan: volumePlan }) },
                      )
                      onSaved(volumePlan.length)
                      // PR-OL5: post-save notice when stale volume outlines exist.
                      if (existingVolumeCount > 0) {
                        setPlanSaveNotice(
                          `卷规划已保存。检测到已生成 ${existingVolumeCount} 个分卷大纲，如果卷名/章数有变动，请手动在底部列表中删除并点 “生成分卷大纲” 重生。`,
                        )
                      } else {
                        setPlanSaveNotice('卷规划已保存。点 “生成分卷大纲” 开始创建。')
                      }
                    } catch (err) {
                      console.error("保存卷规划失败:", err)
                      setPlanSaveNotice('保存失败，请重试。')
                    } finally {
                      setSavingPlan(false)
                      setEditingPlan(false)
                    }
                  }}
                  className="text-xs px-2 py-1 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                >{savingPlan ? "保存中..." : "保存"}</button>
                <button
                  type="button"
                  onClick={() => setEditingPlan(false)}
                  className="text-xs px-2 py-1 rounded bg-white text-gray-700 border border-gray-300 hover:bg-gray-100"
                >取消</button>
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            {volumePlan.map((v, vi) => (
              <div key={v.idx} className="text-xs text-gray-700 bg-white rounded px-2 py-1.5">
                {!editingPlan ? (
                  <>
                    <span className="font-semibold text-gray-900">第{v.idx}卷 {v.title}</span>
                    <span className="text-gray-500 ml-1">({v.est_chapters}章)</span>
                    {v.theme && <span className="text-gray-600"> · {v.theme}</span>}
                    {v.core_conflict && <div className="text-gray-500 mt-0.5">冲突: {v.core_conflict}</div>}
                  </>
                ) : (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-gray-500">第{v.idx}卷</span>
                    <input
                      type="text"
                      value={v.title}
                      onChange={(e) => {
                        const next = [...volumePlan]
                        next[vi] = { ...v, title: e.target.value }
                        onPlanChange(next)
                      }}
                      placeholder="卷名"
                      className="flex-1 min-w-[100px] px-2 py-0.5 border border-gray-300 rounded text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      value={v.est_chapters}
                      onChange={(e) => {
                        const next = [...volumePlan]
                        next[vi] = { ...v, est_chapters: parseInt(e.target.value || "0", 10) || 0 }
                        onPlanChange(next)
                      }}
                      className="w-16 px-2 py-0.5 border border-gray-300 rounded text-xs"
                    />
                    <span className="text-gray-500">章</span>
                    {v.theme && <div className="w-full text-gray-600 mt-0.5">主题: {v.theme}</div>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {planSaveNotice && (
        <div className="mb-3 border border-emerald-200 bg-emerald-50 rounded-lg p-2.5 flex items-start justify-between gap-2">
          <span className="text-xs text-emerald-900">{planSaveNotice}</span>
          <button
            type="button"
            onClick={() => setPlanSaveNotice(null)}
            className="text-xs text-emerald-700 hover:underline"
          >关闭</button>
        </div>
      )}
      {(!volumePlan || volumePlan.length === 0) && outlinePreview && (
        <div className="mb-4 border border-amber-200 bg-amber-50 rounded-xl p-3">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm font-medium text-amber-900">⚠ AI 未输出结构化卷规划</span>
            <span className="text-xs text-amber-700">(探测到 {detectVolumeCount(outlinePreview) || 3} 卷，已作为 fallback)</span>
          </div>
          <div className="text-xs text-amber-800">
            请手动确认 / 调整下方“共 N 卷”，或返回修改大纲 让其明确输出 {"<volume-plan>"} JSON 块。
          </div>
        </div>
      )}
    </>
  )
}
