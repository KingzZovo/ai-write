'use client'

import { VolumeOutlineBlock } from '@/components/outline/VolumeOutlineBlock'
import type { Chapter, Volume } from '@/stores/projectStore'

// 大纲向导第 3 步(完成页):列出各卷及章数,展开可看分卷大纲,底部"开始创作"进入编辑器。
// 进入编辑器时选哪一章由父级决定,这里只请求开始。
export function WizardDoneStep({
  progress,
  volumes,
  chapters,
  volumeOutlines,
  onStart,
}: {
  progress: string
  volumes: Volume[]
  chapters: Chapter[]
  volumeOutlines: Record<number, Record<string, unknown>>
  onStart: () => void
}) {
  return (
    <div>
      <h2 className="text-xl font-bold text-gray-900 mb-2">
        第三步：完成
      </h2>
      <p className="text-gray-500 mb-4 text-sm">
        分卷与章节已创建完毕。点击下方按钮进入编辑器开始写作，也可展开各卷查看分卷大纲。
      </p>

      {progress && (
        <div className="mb-4 px-4 py-2 bg-green-50 text-sm text-green-800 rounded-lg border border-green-200">
          {progress}
        </div>
      )}

      <div className="space-y-3 mb-4">
        {volumes.map((v) => {
          const volChapters = chapters.filter(
            (c) => (c.volume_id ?? c.volumeId) === v.id
          )
          const vo = volumeOutlines[v.volume_idx ?? v.volumeIdx]
          return (
            <details
              key={v.id}
              className="border rounded-xl overflow-hidden"
            >
              <summary className="cursor-pointer px-4 py-2.5 bg-gray-50 hover:bg-gray-100 flex items-center justify-between">
                <span className="font-medium text-gray-800">
                  {v.title}
                </span>
                <span className="text-xs text-gray-500">
                  {volChapters.length} 章
                </span>
              </summary>
              <div className="px-4 py-3 bg-white border-t text-sm">
                {vo ? (
                  <VolumeOutlineBlock data={vo} />
                ) : (
                  <div className="text-gray-400">暂无大纲</div>
                )}
              </div>
            </details>
          )
        })}
      </div>

      <div className="flex gap-3">
        <button
          onClick={onStart}
          className="px-6 py-2.5 bg-purple-600 text-white rounded-xl hover:bg-purple-700 text-sm font-medium"
        >
          开始创作
        </button>
      </div>
    </div>
  )
}
