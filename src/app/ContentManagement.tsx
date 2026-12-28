import { Tabs } from '../shared/ui/Tabs'
import { useSessionState } from '../shared/lib/useSessionState'
import { ContentDashboard, type Article } from '../features/articles'
import { TaxonomyManager } from '../features/taxonomy/TaxonomyManager'

const CONTENT_TABS = [
  { value: 'contents', label: '内容' },
  { value: 'categories', label: '分类' },
  { value: 'tags', label: '标签' },
] as const

type Props = {
  categories: string[]
  tags: string[]
  busy: boolean
  notice: string
  onCreate: (type: Article['type']) => void
  onOpen: (id: string) => void
  returnTo: string | null
  onReturnFocus: () => void
  onTrash: () => void
  onChanged: () => void
  onDirtyChange: (value: boolean) => void
  onBusyChange: (value: boolean) => void
  dirty: boolean
  pending: boolean
}
export function ContentManagement(p: Props) {
  const [tab, setTab] = useSessionState<'contents' | 'categories' | 'tags'>(
    'content.tab',
    'contents',
  )
  const navigation = (
    <Tabs
      label="内容管理页签"
      items={CONTENT_TABS}
      value={tab}
      disabled={p.pending}
      onChange={(key) => {
        if (tab !== key && (!p.dirty || window.confirm('当前修改尚未保存，确定放弃吗？')))
          setTab(key)
      }}
    />
  )
  return tab === 'contents' ? (
    <ContentDashboard {...p} navigation={navigation} />
  ) : (
    <TaxonomyManager key={tab} {...p} kind={tab} navigation={navigation} />
  )
}
