'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { apiFetch } from '@/lib/api'
import { VolumeOutlineBlock } from '@/components/outline/VolumeOutlineBlock'
import type { Volume } from '@/stores/projectStore'

const AuthorVolumeOutlineEditor = dynamic(() => import('@/components/outline/VolumeOutlineEditor').then(m => m.VolumeOutlineEditor), { ssr: false })

// 卷目录里的单卷卡片:折叠展示大纲,支持改卷名、上下移动、删除和进入大纲编辑。
function VolumeOutlineCard({
  volume, data, projectId, onSaved, onVolumeChanged,
}: {
  volume: Volume
  data: Record<string, unknown>
  projectId: string
  onSaved: () => void
  onVolumeChanged?: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [operationError, setOperationError] = useState<string | null>(null)
  const [structureBusy, setStructureBusy] = useState(false)
  // PR-OL7: inline edit volume title (separate from outline content edit).
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(volume.title || "")
  const [savingTitle, setSavingTitle] = useState(false)

  const saveTitle = async () => {
    if (savingTitle || structureBusy || !titleDraft.trim()) return
    setSavingTitle(true)
    try {
      const updated = await apiFetch<{ id: string; title: string }>(
        `/api/projects/${projectId}/volumes/${volume.id}`,
        { method: "PUT", body: JSON.stringify({ title: titleDraft.trim() }) },
      )
      if (updated.id !== volume.id) throw new Error('返回了另一分卷的保存结果。')
      setEditingTitle(false)
      onVolumeChanged?.()
    } catch (err) {
      setOperationError('卷名保存未确认，请重新读取目录核对。')
    } finally {
      setSavingTitle(false)
    }
  }

  // PR-OL8: move (swap volume_idx) and delete.
  const moveVolume = async (direction: "up" | "down") => {
    if (structureBusy || savingTitle) return
    setStructureBusy(true)
    setOperationError(null)
    try {
      const allVolumes = await apiFetch<Volume[]>(`/api/projects/${projectId}/volumes`)
      const sorted = [...allVolumes].sort(
        (a, b) => (a.volume_idx ?? a.volumeIdx) - (b.volume_idx ?? b.volumeIdx),
      )
      const position = sorted.findIndex((item) => item.id === volume.id)
      const actual = sorted[position]
      const target = sorted[position + (direction === 'up' ? -1 : 1)]
      if (!actual || !target) {
        setOperationError(!actual ? '当前分卷已变化，请重新读取目录。' : direction === 'up' ? '已是第一卷。' : '已是最后一卷。')
        return
      }
      await apiFetch(`/api/projects/${projectId}/volumes/${volume.id}/move`, {
        method: 'POST', body: JSON.stringify({ neighbor_id: target.id,
          expected_idx: actual.volume_idx ?? actual.volumeIdx,
          expected_neighbor_idx: target.volume_idx ?? target.volumeIdx }),
      })
      onVolumeChanged?.()
    } catch (err) {
      setOperationError('分卷移动未确认，请先重新读取目录，核对实际顺序后再操作。')
      onVolumeChanged?.()
    } finally { setStructureBusy(false) }
  }

  const deleteVolume = async () => {
    if (structureBusy || savingTitle || !confirm(`确定删除 《${volume.title}》 及其所有章节吗？此操作不可逆。`)) return
    setStructureBusy(true)
    setOperationError(null)
    try {
      await apiFetch(`/api/projects/${projectId}/volumes/${volume.id}`, { method: "DELETE" })
      onVolumeChanged?.()
    } catch (err) {
      setOperationError('分卷删除未确认，请重新读取目录核对。')
      onVolumeChanged?.()
    } finally { setStructureBusy(false) }
  }


  return (
    <details className="border rounded-xl overflow-hidden">
      <summary className="cursor-pointer px-4 py-2 bg-gray-50 text-sm font-medium text-gray-700 hover:bg-gray-100 flex items-center justify-between">
        <div className="flex-1 flex items-center gap-2" onClick={(e) => editingTitle && e.preventDefault()}>
          {editingTitle ? (
            <>
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onClick={(e) => e.preventDefault()}
                className="flex-1 min-w-[120px] px-2 py-0.5 border border-blue-300 rounded text-sm"
              />
              <button
                onClick={(e) => { e.preventDefault(); saveTitle() }}
                disabled={savingTitle}
                className="text-xs px-2 py-0.5 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >{savingTitle ? "保存中..." : "保存名"}</button>
              <button
                onClick={(e) => { e.preventDefault(); setTitleDraft(volume.title || ""); setEditingTitle(false) }}
                className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-700 hover:bg-gray-200"
              >取消</button>
            </>
          ) : (
            <>
              <span>{volume.title}</span>
              <button
                onClick={(e) => { e.preventDefault(); setTitleDraft(volume.title || ""); setEditingTitle(true) }}
                className="text-xs text-gray-500 hover:text-blue-600 hover:underline"
                title="重命名本卷"
              >✎</button>
            </>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            disabled={structureBusy || savingTitle}
            onClick={(e) => { e.preventDefault(); void moveVolume("up") }}
            className="text-xs px-1.5 py-0.5 rounded bg-gray-100 hover:bg-gray-200"
            title="上移"
          >↑</button>
          <button
            disabled={structureBusy || savingTitle}
            onClick={(e) => { e.preventDefault(); void moveVolume("down") }}
            className="text-xs px-1.5 py-0.5 rounded bg-gray-100 hover:bg-gray-200"
            title="下移"
          >↓</button>
          <button
            disabled={structureBusy || savingTitle}
            onClick={(e) => { e.preventDefault(); void deleteVolume() }}
            className="text-xs px-1.5 py-0.5 rounded text-red-600 hover:bg-red-50"
            title="删除本卷"
          >✖</button>
          <button
            onClick={(e) => { e.preventDefault(); setEditing((v) => !v) }}
            className="text-xs text-blue-600 hover:underline ml-2"
          >
            {editing ? '收起编辑稿' : '编辑大纲'}
          </button>
        </div>
      </summary>
      <div className="px-4 py-3 bg-white border-t text-sm">
        {operationError && <p role="alert" className="mb-3 text-red-700">{operationError}</p>}
        {editing ? (
          <AuthorVolumeOutlineEditor projectId={projectId} volumeId={volume.id}
            onClose={() => setEditing(false)} onSaved={onSaved} />
        ) : (
          <VolumeOutlineBlock data={data} />
        )}
      </div>
    </details>
  )
}

export { VolumeOutlineCard }
