'use client'

import { useEffect, useState } from 'react'
import { MobileTask, MobileTaskDetail, watchMobileTask } from './mobileTaskProgress'

/**
 * 任务详情的读取状态。
 *
 * 2026-11-19 修:此前用**对象引用**判断"这份 detail 还属不属于当前 task"
 * (`previous?.task === task`)。任务列表每次轮询都会重建对象,于是同一条任务的
 * 详情会被反复丢弃:界面表现为候选全文/进度记录一闪就没,并且每次都要重新读取。
 * 现在按**稳定身份**(projectId + taskId)比较 —— 身份不变就保留已读回的详情,
 * 身份变了才重置。来源字段(task_type/chapter_id/volume_idx)的真实变化仍由
 * `parseMobileTaskDetail` 的严格校验拦截。
 */
export function useMobileTaskProgress(task: MobileTask | null) {
  const [attempt, setAttempt] = useState(0)
  const key = task ? `${task.projectId}::${task.taskId}` : null
  const [snapshot, setSnapshot] = useState<{
    key: string
    task: MobileTask
    detail: MobileTaskDetail | null
    error: string | null
    loading: boolean
  } | null>(null)
  // 身份变了就丢弃旧快照:在渲染期调整,避免在 effect 里同步 setState。
  // 之后 loading 由 `!!task` 推出,detail / error 为空,与原先"换身份即重置"一致。
  if (snapshot && snapshot.key !== key) setSnapshot(null)

  useEffect(() => {
    if (!task || key === null) return
    const sameKey = (previous: { key: string } | null) => previous?.key === key
    // 注意:不能只在 `previous?.key === key` 时才写入 —— 读取(尤其本地/测试)可能在
    // React 应用上一次更新**之前**就返回,此时 previous 还是旧的(或 null),
    // 只认同 key 的写法会把刚到手的详情直接丢掉,表现为"读到了但界面没有"的间歇失败。
    // key 不匹配时就用当前 key 建一份快照。
    return watchMobileTask(task, {
      received: (detail) => setSnapshot((previous) => (
        sameKey(previous)
          ? { ...previous!, task, detail, error: null, loading: false }
          : { key, task, detail, error: null, loading: false })),
      failed: (error) => setSnapshot((previous) => (
        sameKey(previous)
          ? { ...previous!, task, error, loading: false }
          : { key, task, detail: null, error, loading: false })),
    })
    // 依赖只写稳定身份与重试计数:列表刷新(引用变化)不应重启轮询或清空详情。
  }, [key, attempt])

  const current = snapshot?.key === key ? snapshot : null
  return { detail: current?.detail ?? null, error: current?.error ?? null, loading: current?.loading ?? !!task,
    // 重试:同身份的详情保留,清掉旧错误并回到加载态(原先由 effect 开头的同步写入完成)。
    retry: () => {
      setSnapshot((previous) => (previous?.key === key ? { ...previous, error: null, loading: true } : previous))
      setAttempt((value) => value + 1)
    } }
}
