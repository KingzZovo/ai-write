'use client'

import { useState } from 'react'
import { apiFetch } from '@/lib/api'
import type { Chapter } from '@/stores/projectStore'

// 章节标题旁的"目标字数"行内编辑器。章未设置时回退显示项目默认值。
export function ChapterTargetWordsEditor({
  projectId,
  chapter,
  projectDefault,
  onSaved,
}: {
  projectId: string
  chapter: Chapter
  projectDefault: number | null | undefined
  onSaved: () => void
}) {
  const initial = chapter.target_word_count ?? null
  const [text, setText] = useState(initial != null ? String(initial) : '')
  const [editing, setEditing] = useState(false)
  const effective = initial != null ? initial : (projectDefault ?? null)
  const save = async () => {
    const trimmed = text.trim()
    const n: number | null = trimmed ? parseInt(trimmed, 10) : null
    if (trimmed && (Number.isNaN(n!) || (n as number) <= 0)) return
    await apiFetch(`/api/projects/${projectId}/chapters/${chapter.id}`, {
      method: 'PUT',
      body: JSON.stringify({ target_word_count: n }),
    })
    setEditing(false)
    onSaved()
  }
  return (
    <span className="text-xs text-gray-500">
      {editing ? (
        <>
          目标：
          <input
            type="number"
            min={0}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => { if (e.key === 'Enter') save() }}
            autoFocus
            className="w-20 px-1 py-0.5 text-xs border border-blue-300 rounded ml-1"
            placeholder={projectDefault ? String(projectDefault) : '默认'}
          />
        </>
      ) : (
        <button onClick={() => setEditing(true)} className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] tabular-nums transition-colors duration-150 hover:bg-gray-200 hover:text-gray-800">
          目标 {effective ? `${effective.toLocaleString()} 字` : '未设'}
          {initial == null && projectDefault ? '（默认）' : ''}
        </button>
      )}
    </span>
  )
}
