import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DesktopWorkspace from '@/components/workspace/DesktopWorkspace'
import { apiFetch } from '@/lib/api'
import { useProjectStore } from '@/stores/projectStore'

const routing = vi.hoisted(() => ({ id: 'p1', router: { push: vi.fn(), replace: vi.fn() } }))
vi.mock('@/lib/api', async (original) => ({
  ...await original<typeof import('@/lib/api')>(), apiFetch: vi.fn(), apiSSE: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => routing.router,
  useSearchParams: () => new URLSearchParams(`id=${routing.id}`),
}))
// 懒加载面板在这里不是被测对象,统一换成空组件。
vi.mock('next/dynamic', () => ({ default: () => () => null }))
vi.mock('@/lib/i18n/I18nProvider', () => ({ useT: () => (key: string) => key }))
// 真实布局会把 sidebar / editor 同时挂进桌面和移动两棵树,同一段文字出现两次;桩成只挂一份。
vi.mock('@/components/workspace/WorkspaceLayout', () => ({
  WorkspaceLayout: ({ sidebar, editor, panel }: { sidebar: React.ReactNode; editor: React.ReactNode; panel: React.ReactNode }) => (
    <div>
      <aside>{sidebar}</aside>
      <main>{editor}</main>
      <section>{panel}</section>
    </div>
  ),
}))
vi.mock('@/components/panels/GeneratePanel', () => ({ GeneratePanel: () => null, getSelectedStructureBookId: () => null }))

const api = vi.mocked(apiFetch)
const initialStore = useProjectStore.getState()

type ChapterFixture = { id: string; title: string; status: string; word_count: number }

function chapterRow(row: ChapterFixture, index: number) {
  return { ...row, volume_id: 'v1', chapter_idx: index + 1 }
}

function setup(options: { volumes?: unknown[]; chapters?: ChapterFixture[] } = {}) {
  const calls: string[] = []
  const volumes = options.volumes ?? []
  const chapters = (options.chapters ?? []).map(chapterRow)
  api.mockImplementation(async (path: string) => {
    calls.push(path)
    if (path === `/api/projects/${routing.id}`) return { id: routing.id, title: '测试书', genre: '测试' }
    if (path.endsWith('/volumes')) return volumes
    if (path.includes('lightweight=true')) return chapters
    if (path.endsWith('/outlines')) return []
    if (path.includes('outline-readiness')) {
      return { project_id: routing.id, chapter_id: null, ready: true, missing_layers: [],
        layers: { book: { ready: true }, volume: { ready: true }, chapter: { ready: true } } }
    }
    // 流水线、后台任务、设定提取等旁路面板的轮询读取:空结果即可。
    return []
  })
  return calls
}

beforeEach(() => {
  useProjectStore.setState(initialStore, true)
  routing.id = 'p1'
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe('DesktopWorkspace 数据加载', () => {
  it('URL 带项目 id 时依次读取项目、分卷、章节(轻量)与大纲', async () => {
    const calls = setup()
    render(<DesktopWorkspace />)
    await waitFor(() => expect(calls).toContain('/api/projects/p1/outlines'))
    expect(calls).toContain('/api/projects/p1')
    expect(calls).toContain('/api/projects/p1/volumes')
    expect(calls).toContain('/api/projects/p1/chapters?lightweight=true')
  })

  it('加载完成后项目进入 store,标题显示在侧栏', async () => {
    setup()
    render(<DesktopWorkspace />)
    await screen.findByText('测试书')
    expect(useProjectStore.getState().currentProject?.id).toBe('p1')
  })
})

describe('DesktopWorkspace 空项目', () => {
  it('没有任何大纲和章节时停在向导第一步', async () => {
    setup()
    render(<DesktopWorkspace />)
    expect(await screen.findByText('第一步：输入你的小说创意')).toBeTruthy()
    expect(screen.getByText('生成全书大纲')).toBeTruthy()
  })

  it('侧栏统计为 0 卷 0 章', async () => {
    setup()
    render(<DesktopWorkspace />)
    await screen.findByText('第一步：输入你的小说创意')
    expect(screen.getByText('0 完成')).toBeTruthy()
    expect(screen.getByText('0 个分卷')).toBeTruthy()
    expect(screen.getByText('0 个细纲')).toBeTruthy()
  })
})

describe('DesktopWorkspace 已有章节', () => {
  const chapters: ChapterFixture[] = [
    { id: 'a', title: '第一章', status: 'completed', word_count: 2000 },
    { id: 'b', title: '第二章', status: 'needs_review', word_count: 1800 },
    { id: 'c', title: '第三章', status: 'draft', word_count: 0 },
  ]
  const volumes = [{ id: 'v1', title: '第一卷', volume_idx: 1 }]

  it('侧栏统计按章节状态计数完成章', async () => {
    setup({ volumes, chapters })
    render(<DesktopWorkspace />)
    expect(await screen.findByText('1 完成')).toBeTruthy()
    expect(screen.getByText('3 章')).toBeTruthy()
  })

  it('章节进入 store;卷目录默认折叠,点开所在卷后能看到章标题', async () => {
    setup({ volumes, chapters })
    render(<DesktopWorkspace />)
    const volumeTitle = await screen.findByText('第一卷')
    // 章节行文本是"位置标签 + 标题"(无 global_idx 时标签为"卷内第N章"),所以按结尾匹配标题。
    expect(screen.queryByText(/第一章$/)).toBeNull()
    fireEvent.click(volumeTitle)
    expect(await screen.findByText(/第一章$/)).toBeTruthy()
    expect(screen.getByText(/第二章$/)).toBeTruthy()
    expect(useProjectStore.getState().chapters).toHaveLength(3)
  })
})
