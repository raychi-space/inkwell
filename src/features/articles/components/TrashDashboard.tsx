import { Card } from '../../../shared/ui/Card'
import { Feedback } from '../../../shared/ui/Feedback'
import { EmptyState } from '../../../shared/ui/EmptyState'
import { Pagination } from '../../../shared/ui/Pagination'
import { Button } from '../../../shared/ui/Button'
import { useSessionState } from '../../../shared/lib/useSessionState'
import { invalidateReadCache } from '../../../shared/api/sessionCache'
import { useEffect, useState } from 'react'
import { listTrashedContent } from '../api'
import type { Article, Page, TrashItem } from '../types'
import { errorMessage } from '../../../shared/lib/errors'
import { TrashActionDialog, type TrashActionKind } from './TrashAction'
import { TrashPreviewDialog } from './TrashPreviewDialog'
import { PageHeader } from '../../../shared/ui/PageHeader'
import './trash-dashboard.css'

const trashDate = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

export function TrashDashboard({
  busy,
  notice,
  onBusy,
  onRecovered,
  onNotice,
}: {
  busy: boolean
  notice: string
  onBusy: (busy: boolean) => void
  onRecovered: (article: Article) => void
  onNotice: (message: string) => void
}) {
  const [page, setPage] = useSessionState('trash.page', 1)
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState<Page<TrashItem> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<{ item: TrashItem; opener: HTMLButtonElement } | null>(
    null,
  )
  const [selected, setSelected] = useState<{ item: TrashItem; kind: TrashActionKind } | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setResult(null)
    setError('')
    void listTrashedContent(page, controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return
        const lastPage = Math.max(1, Math.ceil(value.total / value.pageSize))
        if (page > lastPage && !value.items.length) {
          invalidateReadCache()
          setPage(lastPage)
        } else setResult(value)
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(errorMessage(cause))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [page, retry])

  function refresh() {
    invalidateReadCache()
    setRetry((value) => value + 1)
  }

  return (
    <main className="workspace studio-page dashboard-page trash-page">
      <PageHeader
        title="回收站"
        subtitle="内容会保留到手动删除。恢复后存为草稿。"
        actions={
          <Button disabled={busy || loading} onClick={refresh}>
            刷新
          </Button>
        }
      />
      {notice && <Feedback>{notice}</Feedback>}
      <Card className="trash-panel" aria-label="回收站内容" aria-busy={loading}>
        {loading && (
          <p className="trash-loading" role="status">
            加载回收站…
          </p>
        )}
        {error && (
          <Feedback tone="error" busy={busy} onRetry={refresh} retryLabel="重新加载">
            {error}
          </Feedback>
        )}
        {result &&
          (result.items.length ? (
            <>
              <div className="trash-columns">
                <span>
                  内容{result.total <= result.pageSize && <small>共 {result.total} 条</small>}
                </span>
                <span>移入时间</span>
                <span>操作</span>
              </div>
              <ul className="trash-list" aria-label="已移除的内容">
                {result.items.map((item) => (
                  <li className="trash-item" key={item.id}>
                    <div className="trash-content">
                      <h2 className="trash-item-title">
                        <Button
                          variant="unstyled"
                          className="trash-preview-link"
                          aria-haspopup="dialog"
                          onClick={(event) => setPreview({ item, opener: event.currentTarget })}
                        >
                          {item.title || (item.type === 'POST' ? '无标题帖子' : '无标题文章')}
                        </Button>
                      </h2>
                      <span className="trash-type">
                        {item.type === 'ARTICLE' ? '文章' : '帖子'}
                      </span>
                    </div>
                    <time dateTime={item.trashedAt}>
                      <span className="sr-only">移入时间 </span>
                      {trashDate.format(new Date(item.trashedAt))}
                    </time>
                    <div className="trash-actions">
                      <Button
                        disabled={busy}
                        onClick={() => setSelected({ item, kind: 'recover' })}
                      >
                        恢复为草稿
                      </Button>
                      <Button
                        variant="danger"
                        disabled={busy}
                        onClick={() => setSelected({ item, kind: 'purge' })}
                      >
                        永久删除
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
              {result.total > result.pageSize && (
                <Pagination
                  {...result}
                  busy={busy || loading}
                  onPage={setPage}
                  label="回收站分页"
                />
              )}
            </>
          ) : (
            <EmptyState title="回收站为空。" />
          ))}
      </Card>
      {preview && <TrashPreviewDialog {...preview} onClose={() => setPreview(null)} />}
      {selected && (
        <TrashActionDialog
          {...selected.item}
          kind={selected.kind}
          onBusy={onBusy}
          onClose={() => setSelected(null)}
          onComplete={(article) => {
            if (article) onRecovered(article)
            else {
              setSelected(null)
              setRetry((value) => value + 1)
              onNotice('已永久删除该内容。')
            }
          }}
        />
      )}
    </main>
  )
}
