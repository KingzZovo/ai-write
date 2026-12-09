'use client'

import { useEffect, useState } from 'react'

// 章节正文流式生成期间显示在文本框上方的紧凑状态条:当前阶段、已用时间、取消按钮。
export function GenerationProgressStrip({
  phase,
  startedAt,
  onCancel,
}: {
  phase: string
  startedAt: number | null
  onCancel: () => void
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const elapsed = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0
  const mm = Math.floor(elapsed / 60)
  const ss = String(elapsed % 60).padStart(2, '0')
  return (
    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800 motion-safe:transition-[opacity,transform] motion-safe:duration-300 motion-safe:starting:-translate-y-1 motion-safe:starting:opacity-0">
      <div className="flex min-w-0 items-center gap-2">
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75 motion-safe:animate-ping" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-500" />
        </span>
        <span className="truncate">{phase}</span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="tabular-nums text-blue-600">
          {mm}:{ss}
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-transparent px-2 py-0.5 text-red-600 transition-colors duration-150 hover:border-red-200 hover:bg-red-50"
        >
          取消生成
        </button>
      </div>
    </div>
  )
}
