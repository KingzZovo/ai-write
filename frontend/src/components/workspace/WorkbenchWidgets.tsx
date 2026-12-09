'use client'

// 工作台里反复使用的小型展示组件:状态胶囊、指标格、标签按钮、卡片、抽屉入口按钮。
// 都是无状态的纯展示,图标由调用方以组件形式传入。

export function StatusPill({
  tone = 'gray',
  children,
}: {
  tone?: 'gray' | 'green' | 'amber' | 'red' | 'blue' | 'purple'
  children: React.ReactNode
}) {
  const tones = {
    gray: 'border-gray-200 bg-gray-50 text-gray-600',
    green: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    amber: 'border-amber-200 bg-amber-50 text-amber-700',
    red: 'border-red-200 bg-red-50 text-red-700',
    blue: 'border-blue-200 bg-blue-50 text-blue-700',
    purple: 'border-violet-200 bg-violet-50 text-violet-700',
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-60" />
      {children}
    </span>
  )
}

export function WorkbenchMetric({
  label,
  value,
  hint,
}: {
  label: string
  value: string | number
  hint?: string
}) {
  return (
    <div className="min-w-0 rounded-md border border-gray-200 bg-white px-2.5 py-2">
      <div className="text-[10px] font-medium uppercase tracking-wide text-gray-400">{label}</div>
      <div className="mt-0.5 text-sm font-semibold tabular-nums text-gray-900">{value}</div>
      {hint && <div className="mt-0.5 truncate text-[10px] text-gray-500">{hint}</div>}
    </div>
  )
}

export function WorkbenchTabButton({
  active,
  label,
  icon: Icon,
  onClick,
}: {
  active: boolean
  label: string
  icon: React.ComponentType<{ className?: string }>
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-medium transition-all duration-150 motion-safe:active:scale-[0.97] ${
        active
          ? 'border-gray-900 bg-gray-900 text-white shadow-sm'
          : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900'
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{label}</span>
    </button>
  )
}

export function WorkbenchCard({
  title,
  icon: Icon,
  children,
  action,
}: {
  title: string
  icon: React.ComponentType<{ className?: string }>
  children: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <section className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-gray-100 bg-gray-50/60 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className="h-4 w-4 shrink-0 text-gray-400" />
          <h3 className="truncate text-sm font-semibold tracking-tight text-gray-900">{title}</h3>
        </div>
        {action}
      </div>
      <div className="p-3">{children}</div>
    </section>
  )
}

export function DrawerLinkButton({
  label,
  icon: Icon,
  onClick,
  hint,
}: {
  label: string
  icon: React.ComponentType<{ className?: string }>
  onClick: () => void
  hint?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-left transition-all duration-150 hover:border-gray-300 hover:bg-gray-50 hover:shadow-sm motion-safe:active:scale-[0.99]"
    >
      <span className="flex items-center gap-2 text-sm font-medium text-gray-800">
        <Icon className="h-4 w-4 text-gray-500" />
        {label}
      </span>
      {hint && <span className="mt-0.5 block pl-6 text-[11px] leading-relaxed text-gray-500">{hint}</span>}
    </button>
  )
}
