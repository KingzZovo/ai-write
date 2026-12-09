import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DrawerLinkButton,
  StatusPill,
  WorkbenchCard,
  WorkbenchMetric,
  WorkbenchTabButton,
} from '@/components/workspace/WorkbenchWidgets'

// 图标按组件形式传入,这里用带 testid 的桩,便于断言 className 是否透传。
function IconStub({ className }: { className?: string }) {
  return <svg data-testid="icon" className={className} />
}

afterEach(() => cleanup())

describe('StatusPill', () => {
  it('默认是灰色调,并渲染子内容', () => {
    render(<StatusPill>待审</StatusPill>)
    const pill = screen.getByText('待审')
    expect(pill.className).toContain('bg-gray-50')
  })

  it.each([
    ['green', 'bg-emerald-50'],
    ['amber', 'bg-amber-50'],
    ['red', 'bg-red-50'],
    ['blue', 'bg-blue-50'],
    ['purple', 'bg-violet-50'],
  ] as const)('%s 色调使用对应配色', (tone, expected) => {
    render(<StatusPill tone={tone}>文字</StatusPill>)
    expect(screen.getByText('文字').className).toContain(expected)
  })
})

describe('WorkbenchMetric', () => {
  it('显示标签与数值,没有 hint 时不渲染提示行', () => {
    const { container } = render(<WorkbenchMetric label="完成" value={12} />)
    expect(screen.getByText('完成')).toBeTruthy()
    expect(screen.getByText('12')).toBeTruthy()
    expect(container.querySelector('.truncate')).toBeNull()
  })

  it('有 hint 时渲染提示行;数值 0 也要显示', () => {
    render(<WorkbenchMetric label="待审" value={0} hint="共 3 章" />)
    expect(screen.getByText('0')).toBeTruthy()
    expect(screen.getByText('共 3 章')).toBeTruthy()
  })
})

describe('WorkbenchTabButton', () => {
  it('点击触发回调,图标收到 className', () => {
    const onClick = vi.fn()
    render(<WorkbenchTabButton active={false} label="设定" icon={IconStub} onClick={onClick} />)
    fireEvent.click(screen.getByRole('button', { name: '设定' }))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('icon').getAttribute('class')).toContain('h-3.5')
  })

  it('激活态使用深色样式,未激活态使用浅色样式', () => {
    const { rerender } = render(<WorkbenchTabButton active label="设定" icon={IconStub} onClick={() => {}} />)
    expect(screen.getByRole('button').className).toContain('bg-gray-900')
    rerender(<WorkbenchTabButton active={false} label="设定" icon={IconStub} onClick={() => {}} />)
    expect(screen.getByRole('button').className).not.toContain('bg-gray-900')
  })

  it('是 type=button,放进表单里不会触发提交', () => {
    render(<WorkbenchTabButton active={false} label="设定" icon={IconStub} onClick={() => {}} />)
    expect(screen.getByRole('button').getAttribute('type')).toBe('button')
  })
})

describe('WorkbenchCard', () => {
  it('渲染标题、图标与正文', () => {
    render(<WorkbenchCard title="记忆层" icon={IconStub}><p>正文内容</p></WorkbenchCard>)
    expect(screen.getByRole('heading', { name: '记忆层' })).toBeTruthy()
    expect(screen.getByText('正文内容')).toBeTruthy()
    expect(screen.getByTestId('icon')).toBeTruthy()
  })

  it('action 插槽在标题栏渲染;不传时没有额外节点', () => {
    const { rerender } = render(
      <WorkbenchCard title="记忆层" icon={IconStub} action={<button>刷新</button>}>x</WorkbenchCard>,
    )
    expect(screen.getByRole('button', { name: '刷新' })).toBeTruthy()
    rerender(<WorkbenchCard title="记忆层" icon={IconStub}>x</WorkbenchCard>)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('DrawerLinkButton', () => {
  it('点击触发回调并显示标签', () => {
    const onClick = vi.fn()
    render(<DrawerLinkButton label="伏笔" icon={IconStub} onClick={onClick} />)
    fireEvent.click(screen.getByRole('button', { name: '伏笔' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('hint 存在时显示,缺省时不显示', () => {
    const { rerender } = render(<DrawerLinkButton label="伏笔" icon={IconStub} onClick={() => {}} hint="回收进度" />)
    expect(screen.getByText('回收进度')).toBeTruthy()
    rerender(<DrawerLinkButton label="伏笔" icon={IconStub} onClick={() => {}} />)
    expect(screen.queryByText('回收进度')).toBeNull()
  })
})
