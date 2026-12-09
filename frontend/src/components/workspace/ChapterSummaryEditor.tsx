'use client'

import { useEffect, useState } from 'react'
import { apiFetch } from '@/lib/api'
import type { Chapter } from '@/stores/projectStore'

// 标题下方可折叠的"本章摘要"条。摘要会进入 AI 的章节记忆,所以编辑直接 PUT {summary}。
export function ChapterSummaryEditor({
  projectId,
  chapter,
  onSaved,
}: {
  projectId: string
  chapter: Chapter
  onSaved: (summary: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(chapter.summary ?? '')
  const [saving, setSaving] = useState(false)

  // Reset local edit state when switching chapters.
  useEffect(() => {
    setDraft(chapter.summary ?? '')
    setEditing(false)
  }, [chapter.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (saving) return
    setSaving(true)
    try {
      const trimmed = draft.trim()
      await apiFetch(`/api/projects/${projectId}/chapters/${chapter.id}`, {
        method: 'PUT',
        body: JSON.stringify({ summary: trimmed || null }),
      })
      onSaved(trimmed || null)
      setEditing(false)
    } catch (err) {
      console.error('保存章节摘要失败:', err)
      alert('保存摘要失败，请重试。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mb-2 overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-1.5 text-left transition-colors duration-150 hover:bg-gray-100"
      >
        <span className="text-xs font-medium text-gray-700">
          本章摘要
          {!open && chapter.summary && (
            <span className="ml-2 font-normal text-gray-400">
              {chapter.summary.slice(0, 30)}
              {chapter.summary.length > 30 ? '…' : ''}
            </span>
          )}
        </span>
        <span className="text-xs text-gray-400">{open ? '收起' : '展开'}</span>
      </button>
      {open && (
        <div className="border-t border-gray-200 px-3 py-2 motion-safe:transition-opacity motion-safe:duration-200 motion-safe:starting:opacity-0">
          {editing ? (
            <div>
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="概括本章剧情要点、人物变化和承接线索..."
                className="w-full h-24 px-2 py-1.5 text-xs border border-gray-300 rounded-md resize-none transition-shadow duration-150 focus:outline-none focus:ring-2 focus:ring-blue-400/40 focus:border-blue-300"
              />
              <div className="mt-1.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={save}
                  disabled={saving}
                  className="px-3 py-1 text-xs font-medium bg-blue-600 text-white rounded-md transition-all duration-150 hover:bg-blue-700 motion-safe:active:scale-[0.97] disabled:opacity-50"
                >
                  {saving ? '保存中...' : '保存'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraft(chapter.summary ?? '')
                    setEditing(false)
                  }}
                  className="px-3 py-1 text-xs text-gray-600 rounded-md border border-gray-200 bg-white transition-colors duration-150 hover:bg-gray-100"
                >
                  取消
                </button>
              </div>
            </div>
          ) : (
            <div>
              {chapter.summary ? (
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-gray-700">
                  {chapter.summary}
                </p>
              ) : (
                <p className="text-xs text-gray-400">暂无摘要。</p>
              )}
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] text-gray-400">
                  摘要会写入 AI 的章节记忆，作为后续章节生成的上下文。
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDraft(chapter.summary ?? '')
                    setEditing(true)
                  }}
                  className="shrink-0 text-xs text-blue-600 hover:underline"
                >
                  编辑
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
