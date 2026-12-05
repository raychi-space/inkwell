import { Card } from '../shared/ui/Card'
import { Button } from '../shared/ui/Button'
import { useEffect, useState } from 'react'
import { Feedback } from '../shared/ui/Feedback'
import { listArticles } from '../features/articles/api'
import type { Article } from '../features/articles/types'
import { analyticsOverview, analyticsSettings } from '../features/analytics/api'
import { AnalyticsCharts } from '../features/analytics/AnalyticsCharts'
import { readingIntegration } from '../features/reading/api'
import { readingDashboard } from '../features/reading/management-api'
import { ApiError } from '../shared/api/client'
import { invalidateReadCache } from '../shared/api/sessionCache'
import { PageHeader } from '../shared/ui/PageHeader'

const number = new Intl.NumberFormat('zh-CN')
const date = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'short',
  timeStyle: 'short',
})
const day = (offset: number) =>
  new Date(Date.now() + (offset * 24 + 8) * 3600000).toISOString().slice(0, 10)
const statusText: Record<string, string> = {
  healthy: '正常',
  stale: '心跳超时',
  unknown: '尚无心跳',
}
async function overviewContent(signal: AbortSignal) {
  const [published, drafts, recent] = await Promise.all([
    listArticles(1, { status: 'PUBLISHED' }, { pageSize: 1, signal }),
    listArticles(1, { status: 'DRAFT' }, { pageSize: 1, signal }),
    listArticles(1, { sort: 'recent' }, { pageSize: 5, signal }),
  ])
  return { published: published.total, drafts: drafts.total, recent: recent.items }
}

function overviewTrend(signal: AbortSignal) {
  return analyticsOverview(
    { from: day(-6), until: day(0), source: '', ip: '', country: '', province: '', city: '' },
    signal,
  )
}

async function overviewReading(signal: AbortSignal) {
  try {
    const integration = await readingIntegration(signal)
    if (integration.mode !== 'aihot' || !integration.managementConfigured) return null
    return await readingDashboard({ status: 'failed', kind: 'all', page: 1 }, signal)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

function useOverviewSection<T>(read: (signal: AbortSignal) => Promise<T>, revision: number) {
  const [value, setValue] = useState<T>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setFailed(false)
    void read(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setValue(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [read, revision, attempt])
  function retry() {
    invalidateReadCache()
    setAttempt((current) => current + 1)
  }
  return { value, failed, retry }
}

export function OverviewDashboard({
  busy,
  notice,
  onCreate,
  onOpen,
  onContent,
  onAnalytics,
  onReading,
}: {
  busy: boolean
  notice: string
  onCreate: (type: Article['type']) => void
  onOpen: (id: string) => void
  onContent: () => void
  onAnalytics: () => void
  onReading: () => void
}) {
  const [revision, setRevision] = useState(0)
  const content = useOverviewSection(overviewContent, revision)
  const analytics = useOverviewSection(overviewTrend, revision)
  const settings = useOverviewSection(analyticsSettings, revision)
  const reading = useOverviewSection(overviewReading, revision)
  const collectionStatus = !settings.value
    ? '正在读取采集状态…'
    : !settings.value.configured
      ? '访问统计尚未配置'
      : !settings.value.enabled
        ? '访问统计已关闭'
        : ''
  const metrics = [
    ['今日浏览量', analytics.value?.summary.todayPageViews],
    ['今日访客', analytics.value?.summary.todayVisitors],
    ['已发布内容', content.value?.published],
    ['草稿', content.value?.drafts],
  ] as const

  return (
    <main className="workspace studio-page analytics-page overview-page">
      <PageHeader
        kicker="OVERVIEW"
        title="概览"
        actionsLabel="概览操作"
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                invalidateReadCache()
                setRevision((value) => value + 1)
              }}
            >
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
      <div className="management-scroll overview-scroll">
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        <div className="analytics-metrics overview-metrics">
          {metrics.map(([label, value]) => (
            <Card key={label}>
              <h2>{label}</h2>
              <strong>{value === undefined ? '—' : number.format(value)}</strong>
            </Card>
          ))}
        </div>
        <div className="overview-grid">
          <section className="overview-trend" aria-label="近 7 天访问量">
            <div className="overview-section-heading">
              <h2>近 7 天访问量</h2>
              <Button variant="secondary" onClick={onAnalytics}>
                访问统计 →
              </Button>
            </div>
            {settings.failed ? (
              <Feedback tone="error" onRetry={settings.retry} retryLabel="重试采集状态">
                采集状态暂时无法读取
              </Feedback>
            ) : (
              collectionStatus && <p role="status">{collectionStatus}</p>
            )}
            {analytics.failed && (
              <Feedback tone="error" onRetry={analytics.retry} retryLabel="重试访问统计">
                访问统计暂时无法读取{analytics.value ? '，仍显示上次结果。' : '。'}
              </Feedback>
            )}
            {analytics.value ? (
              <AnalyticsCharts report={analytics.value} lineOnly />
            ) : (
              !analytics.failed && <p role="status">正在读取访问统计…</p>
            )}
          </section>
          <section className="dashboard-card overview-reading">
            <div className="overview-section-heading">
              <h2>拾阅状态</h2>
              <Button variant="secondary" onClick={onReading}>
                拾阅管理 →
              </Button>
            </div>
            {reading.failed && (
              <Feedback tone="error" onRetry={reading.retry} retryLabel="重试拾阅状态">
                拾阅状态暂时无法读取{reading.value ? '，仍显示上次结果。' : '。'}
              </Feedback>
            )}
            {reading.value ? (
              <>
                <dl>
                  <div>
                    <dt>API</dt>
                    <dd>{statusText[reading.value.processes.api.status] ?? '未知'}</dd>
                  </div>
                  <div>
                    <dt>Worker</dt>
                    <dd>{statusText[reading.value.processes.worker.status] ?? '未知'}</dd>
                  </div>
                  <div>
                    <dt>今日采集</dt>
                    <dd>{number.format(reading.value.counts.collectedToday)} 条</dd>
                  </div>
                  <div>
                    <dt>待处理</dt>
                    <dd>{number.format(reading.value.counts.pending)} 条</dd>
                  </div>
                  <div>
                    <dt>来源异常</dt>
                    <dd>{number.format(reading.value.sources.failing)} 个</dd>
                  </div>
                </dl>
                <p>检查于 {date.format(new Date(reading.value.checkedAt))}</p>
              </>
            ) : (
              !reading.failed && (
                <p role="status">
                  {reading.value === null ? '拾阅管理尚未配置' : '正在读取拾阅状态…'}
                </p>
              )
            )}
          </section>
        </div>
        <section className="dashboard-card overview-recent">
          <div className="overview-section-heading">
            <h2>最近内容</h2>
            <Button variant="secondary" onClick={onContent}>
              内容管理 →
            </Button>
          </div>
          {content.failed && (
            <Feedback tone="error" onRetry={content.retry} retryLabel="重试内容">
              内容暂时无法读取{content.value ? '，仍显示上次结果。' : '。'}
            </Feedback>
          )}
          {!content.value ? (
            !content.failed && <p role="status">正在读取内容…</p>
          ) : content.value.recent.length ? (
            <div className="overview-content-list">
              {content.value.recent.map((item) => (
                <Button
                  variant="unstyled"
                  className="overview-content-row"
                  key={item.id}
                  onClick={() => onOpen(item.id)}
                >
                  <span className="overview-content-title">
                    {item.title || item.bodyMarkdown.trim().slice(0, 60) || '未命名内容'}
                  </span>
                  <span>
                    {item.type === 'ARTICLE' ? '文章' : '帖子'} ·{' '}
                    {item.status === 'DRAFT'
                      ? '草稿'
                      : item.hasUnpublishedChanges
                        ? '已发布 · 有未发布修改'
                        : '已发布'}
                  </span>
                  <time dateTime={item.updatedAt}>{date.format(new Date(item.updatedAt))}</time>
                </Button>
              ))}
            </div>
          ) : (
            <p>暂无内容。</p>
          )}
        </section>
      </div>
    </main>
  )
}
