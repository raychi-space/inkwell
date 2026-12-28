import { Button } from '../../../shared/ui/Button'
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { Feedback } from '../../../shared/ui/Feedback'
import { Pagination } from '../../../shared/ui/Pagination'
import type { AdminFilters } from '../api'
import './content-management.css'
import { useSessionState } from '../../../shared/lib/useSessionState'
import { invalidateReadCache } from '../../../shared/api/sessionCache'
import { useAdminContents } from '../useAdminContents'
import { Select } from '../../../shared/ui/Select'
import { Card } from '../../../shared/ui/Card'
import { EmptyState } from '../../../shared/ui/EmptyState'
import { PageHeader } from '../../../shared/ui/PageHeader'
import { ViewSwap } from '../../../shared/ui/ViewSwap'
import type { Article } from '../types'

type Props = {
  navigation: ReactNode
  categories: string[]
  tags: string[]
  busy: boolean
  notice: string
  onCreate: (type: Article['type']) => void
  onOpen: (id: string) => void
  returnTo: string | null
  onReturnFocus: () => void
}

const typeNames: Record<Article['type'], string> = { ARTICLE: '文章', POST: '帖子' }

const statusOptions = [
  { value: 'all', label: '全部状态' },
  { value: 'PUBLISHED', label: '已发布' },
  { value: 'DRAFT', label: '草稿' },
]
const sortOptions = [
  { value: 'recent', label: '最近更新' },
  { value: 'oldest', label: '最早更新' },
  { value: 'type', label: '按类型' },
  { value: 'category', label: '按分类' },
  { value: 'tag', label: '按标签' },
]

function describeFilters(filters: AdminFilters) {
  return [
    filters.type ? typeNames[filters.type as Article['type']] : '全部类型',
    statusOptions.find((option) => option.value === (filters.status ?? 'all'))?.label,
    filters.category,
    filters.tag,
    sortOptions.find((option) => option.value === filters.sort)?.label,
  ]
    .filter(Boolean)
    .join(' · ')
}
function closeDisclosure(event: KeyboardEvent<HTMLDetailsElement>) {
  if (event.key === 'Escape' && !event.defaultPrevented && event.currentTarget.open) {
    event.preventDefault()
    event.currentTarget.open = false
    event.currentTarget.querySelector('summary')?.focus()
  }
}

function wordCount(markdown: string) {
  const text = markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[#*_`~>|]/g, ' ')
  return (text.match(/[\p{Script=Han}]|[\p{Script=Latin}\p{N}]+/gu) ?? []).length
}

export function ContentDashboard({
  navigation,
  categories,
  tags,
  busy,
  notice,
  onCreate,
  onOpen,
  returnTo,
  onReturnFocus,
}: Props) {
  const mode = 'content'
  const [status, setStatus] = useSessionState('content.status', 'all')
  const [sort, setSort] = useSessionState(mode + '.sort', 'recent')
  const [type, setType] = useSessionState(mode + '.type', 'all')
  const [category, setCategory] = useSessionState(mode + '.category', 'all')
  const [tag, setTag] = useSessionState(mode + '.tag', 'all')

  const [page, setPage] = useSessionState(mode + '.page', 1)
  const { result, applied, loading, error, refresh } = useAdminContents(page, {
    status: status === 'all' ? undefined : status,
    type: type === 'all' ? undefined : type,
    category: category === 'all' ? undefined : category,
    tag: tag === 'all' ? undefined : tag,
    sort,
  })
  const scopedArticles = result?.items ?? []
  const filterPanel = useRef<HTMLDetailsElement>(null)
  const statsPanel = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function dismissOutside(event: PointerEvent) {
      for (const panel of [filterPanel.current, statsPanel.current]) {
        if (panel?.open && event.target instanceof Node && !panel.contains(event.target))
          panel.open = false
      }
    }
    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [])
  const listHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!result || loading || error) return
    if (result.page === page && !result.items.length && page > 1) {
      const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize))
      if (lastPage < page) {
        invalidateReadCache()
        setPage(lastPage)
        return
      }
    }
    if (!returnTo) return
    const target = document.getElementById('content-row-' + returnTo) ?? listHeading.current
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
    onReturnFocus()
  }, [returnTo, result, loading, error, onReturnFocus, page, setPage])
  const changeFilter = (setter: (value: string) => void) => (value: string) => {
    setter(value)
    setPage(1)
  }
  const words = scopedArticles.reduce((sum, article) => sum + wordCount(article.bodyMarkdown), 0)
  const counts = {
    ARTICLE: scopedArticles.filter((article) => article.type === 'ARTICLE').length,
    POST: scopedArticles.filter((article) => article.type === 'POST').length,
  }

  const statusAndSort = (
    <>
      <Select
        label="状态"
        hideLabel
        value={status}
        onChange={changeFilter(setStatus)}
        options={statusOptions}
      />
      <Select
        label="排序"
        hideLabel
        value={sort}
        onChange={changeFilter(setSort)}
        options={sortOptions}
      />
    </>
  )
  const extra = [category !== 'all' && category, tag !== 'all' && tag].filter(Boolean)
  const mobileExtra = [
    status !== 'all' && statusOptions.find((v) => v.value === status)?.label,
    sort !== 'recent' && sortOptions.find((v) => v.value === sort)?.label,
    ...extra,
  ].filter(Boolean)
  const hasFilters =
    type !== 'all' || status !== 'all' || category !== 'all' || tag !== 'all' || sort !== 'recent'
  function resetFilters() {
    setType('all')
    setStatus('all')
    setSort('recent')
    setCategory('all')
    setTag('all')
    setPage(1)
  }
  return (
    <main className="workspace studio-page dashboard-page content-management-list">
      <PageHeader
        title="内容管理"
        actionsLabel="新建内容"
        actions={
          <>
            <Button variant="secondary" disabled={loading || busy} onClick={refresh}>
              刷新
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => onCreate('POST')}>
              ＋ 写帖子
            </Button>
            <Button
              variant="primary"
              className="primary"
              disabled={busy}
              onClick={() => onCreate('ARTICLE')}
            >
              ＋ 写文章
            </Button>
          </>
        }
      />
      {navigation}
      <ViewSwap swapKey="contents" className="studio-view-swap-fill">
        {notice && (
          <p className="notice dashboard-notice" role="status">
            {notice}
          </p>
        )}
        <div className="studio-grid dashboard-grid">
          <Card className="recent-card" aria-labelledby="recent-title">
            <div className="card-head">
              <h2
                className="list-results-heading"
                id="recent-title"
                ref={listHeading}
                tabIndex={-1}
              >
                {result
                  ? `${result.total} ${applied?.type === 'ARTICLE' ? '篇文章' : applied?.type === 'POST' ? '条帖子' : '条内容'}`
                  : '内容列表'}
                {loading && (
                  <span className="content-loading-icon" role="status" aria-label="正在加载内容" />
                )}
              </h2>
              {result && (
                <details className="list-stats" ref={statsPanel} onKeyDown={closeDisclosure}>
                  <summary>本页统计</summary>
                  <dl className="list-stats-body stats-list">
                    <div>
                      <dt>本页正文总字数</dt>
                      <dd>{words.toLocaleString('zh-CN')}</dd>
                    </div>
                    <div>
                      <dt>本页文章</dt>
                      <dd>{counts.ARTICLE}</dd>
                    </div>
                    <div>
                      <dt>本页帖子</dt>
                      <dd>{counts.POST}</dd>
                    </div>
                  </dl>
                </details>
              )}
            </div>
            <div className="content-filters">
              <Select
                label="类型"
                hideLabel
                value={type}
                onChange={changeFilter(setType)}
                options={[
                  { value: 'all', label: '全部类型' },
                  { value: 'ARTICLE', label: '文章' },
                  { value: 'POST', label: '帖子' },
                ]}
              />
              <div className="list-desktop-filter">{statusAndSort}</div>
              <details className="list-filters-more" ref={filterPanel} onKeyDown={closeDisclosure}>
                <summary>
                  <span className="list-desktop-summary">
                    {extra.length ? extra.join(' · ') : '更多筛选'}
                  </span>
                  <span className="list-mobile-summary">
                    {mobileExtra.length ? mobileExtra.join(' · ') : '筛选与排序'}
                  </span>
                </summary>
                <div className="list-filters-popover">
                  <div className="list-mobile-filter">{statusAndSort}</div>
                  <Select
                    label="分类"
                    value={category}
                    onChange={changeFilter(setCategory)}
                    options={[
                      { value: 'all', label: '全部分类' },
                      ...categories.map((name) => ({ value: name, label: name })),
                    ]}
                  />
                  <Select
                    label="标签"
                    value={tag}
                    onChange={changeFilter(setTag)}
                    options={[
                      { value: 'all', label: '全部标签' },
                      ...tags.map((name) => ({ value: name, label: name })),
                    ]}
                  />
                  {hasFilters && <Button onClick={resetFilters}>清除筛选</Button>}
                </div>
              </details>
            </div>
            {error && (
              <Feedback tone="error" onRetry={refresh}>
                <span>{error}</span>
                {result && applied && (
                  <span>
                    仍显示上次结果：{describeFilters(applied)}，第 {result.page} 页。
                  </span>
                )}
              </Feedback>
            )}
            {loading && result && applied && (
              <p className="content-query-status" role="status">
                正在更新，仍显示上次结果：{describeFilters(applied)}，第 {result.page} 页。
              </p>
            )}
            <div className="content-column-labels" aria-hidden="true">
              <span>标题</span>
              <span>发布状态</span>
              <span>更新时间</span>
            </div>
            <div className="content-list" tabIndex={0} aria-busy={loading} aria-label="内容列表">
              {scopedArticles.length ? (
                scopedArticles.map((article) => (
                  <Button
                    variant="unstyled"
                    className="content-row"
                    id={'content-row-' + article.id}
                    key={article.id}
                    onClick={() => onOpen(article.id)}
                  >
                    <span className="content-row-main">
                      <span className="content-title">
                        {article.title ||
                          article.bodyMarkdown
                            .replace(/[#*_`~>]/g, '')
                            .trim()
                            .slice(0, 42) ||
                          `未命名${typeNames[article.type]}`}
                      </span>
                      <span className="content-meta">
                        <span>{typeNames[article.type]}</span>
                        {article.type === 'ARTICLE' && (
                          <>
                            <span>·</span>
                            <span>{article.category ?? '未分类'}</span>
                          </>
                        )}
                        {article.tags.length > 0 && <span>· {article.tags.join('、')}</span>}
                      </span>
                    </span>
                    <span className="content-row-side">
                      <span
                        className={`status-pill ${article.status === 'PUBLISHED' ? 'published' : ''}`}
                      >
                        {article.status === 'PUBLISHED' ? '已发布' : '草稿'}
                      </span>
                      {article.status === 'PUBLISHED' && article.hasUnpublishedChanges && (
                        <span className="status-pill">有未发布修改</span>
                      )}
                    </span>
                    <time dateTime={article.updatedAt}>
                      {new Date(article.updatedAt).toLocaleDateString('zh-CN')}
                    </time>
                  </Button>
                ))
              ) : !loading && !error ? (
                <>
                  <EmptyState title={hasFilters ? '没有符合条件的内容' : '还没有内容'} />
                  {hasFilters && (
                    <Button className="content-reset" onClick={resetFilters}>
                      清除筛选
                    </Button>
                  )}
                </>
              ) : null}
            </div>
            {result && (
              <Pagination
                {...result}
                busy={loading || !!error}
                onPage={setPage}
                label="管理内容分页"
              />
            )}
          </Card>
        </div>
      </ViewSwap>
    </main>
  )
}
