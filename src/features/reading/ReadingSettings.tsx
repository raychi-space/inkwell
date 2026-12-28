import { Button } from '../../shared/ui/Button'
import { useSessionState } from '../../shared/lib/useSessionState'
import { useCallback, useEffect, useState } from 'react'
import { invalidateReadCache } from '../../shared/api/sessionCache'
import { errorMessage } from '../../shared/lib/errors'
import { Feedback } from '../../shared/ui/Feedback'
import { PageHeader } from '../../shared/ui/PageHeader'
import { Card, CardHead } from '../../shared/ui/Card'
import { Tabs } from '../../shared/ui/Tabs'
import { ViewSwap } from '../../shared/ui/ViewSwap'
import { readingIntegration, type ReadingIntegration } from './api'
import { ReadingDashboard } from './ReadingDashboard'
import { ReadingSources } from './ReadingSources'
import { ReadingModels } from './ReadingModels'

const time = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '暂无'

export function ReadingSettings({
  onDirtyChange,
  onBusyChange,
}: {
  onDirtyChange?: (value: boolean) => void
  onBusyChange?: (value: boolean) => void
}) {
  const [state, setState] = useState<ReadingIntegration | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false),
    [pending, setPending] = useState(false)
  const [storedTab, setTab] = useSessionState<'overview' | 'sources' | 'models'>(
    'reading.tab',
    'overview',
  )
  const tab = storedTab === 'sources' || storedTab === 'models' ? storedTab : 'overview'
  const [revision, setRevision] = useState(0)
  const markDirty = useCallback(
    (value: boolean) => {
      setDirty(value)
      onDirtyChange?.(value)
    },
    [onDirtyChange],
  )
  const markBusy = useCallback(
    (value: boolean) => {
      setPending(value)
      onBusyChange?.(value)
    },
    [onBusyChange],
  )
  useEffect(
    () => () => {
      onDirtyChange?.(false)
      onBusyChange?.(false)
    },
    [onDirtyChange, onBusyChange],
  )
  const canDiscard = () =>
    !pending && (!dirty || window.confirm('当前精选配置尚未保存，确定放弃修改吗？'))
  const tabs = [
    { value: 'overview', label: '概览' },
    { value: 'sources', label: '采集来源' },
    { value: 'models', label: '精选模型' },
  ] as const
  function chooseTab(value: typeof tab) {
    if (value === tab) return true
    if (!canDiscard()) return false
    setTab(value)
    return true
  }

  useEffect(() => {
    let active = true
    void readingIntegration()
      .then((value) => {
        if (!active) return
        setState(value)
      })
      .catch((value) => {
        if (!active) return
        setError(errorMessage(value))
      })
    return () => {
      active = false
    }
  }, [])

  async function refresh() {
    if (!canDiscard()) return
    invalidateReadCache()
    setBusy(true)
    setError('')
    try {
      const value = await readingIntegration()
      setState(value)
      setRevision((previous) => previous + 1)
    } catch (value) {
      setError(errorMessage(value))
    } finally {
      setBusy(false)
    }
  }

  const configured = Boolean(state?.mode === 'aihot' && state?.managementConfigured)

  return (
    <main className="workspace studio-page management-page">
      <PageHeader
        title="精选管理"
        actions={
          <Button
            variant="secondary"
            className="secondary-button"
            disabled={busy || pending}
            onClick={() => void refresh()}
          >
            {busy ? '正在查询…' : configured ? '手动刷新' : '刷新状态'}
          </Button>
        }
      />
      <Tabs
        semantic="tablist"
        label="精选管理页签"
        items={tabs}
        value={tab}
        idPrefix="reading-tab-"
        panelId="reading-tabpanel"
        onChange={chooseTab}
      />
      <div className="management-scroll reading-management">
        {error && (
          <Feedback tone="error" onRetry={() => void refresh()} busy={pending || busy}>
            {error}
          </Feedback>
        )}
        <ViewSwap swapKey={tab}>
          <div id="reading-tabpanel" role="tabpanel" aria-labelledby={'reading-tab-' + tab}>
            {!state ? (
              !error && (
                <p className="management-loading" role="status">
                  正在加载精选状态…
                </p>
              )
            ) : configured ? (
              tab === 'overview' ? (
                <ReadingDashboard refresh={revision} />
              ) : tab === 'sources' ? (
                <ReadingSources refresh={revision} onDirty={markDirty} onBusy={markBusy} />
              ) : (
                <ReadingModels refresh={revision} onDirty={markDirty} onBusy={markBusy} />
              )
            ) : (
              <Card>
                <CardHead
                  eyebrow="AIHOT"
                  title="内容服务"
                  aside={<span role="status">{state.connected ? '连接正常' : '暂时无法连接'}</span>}
                />
                <p role="status">管理接口尚未配置。</p>
                <dl className="reading-integration-status">
                  <div>
                    <dt>最近内容更新</dt>
                    <dd>{time(state.updatedAt)}</dd>
                  </div>
                  <div>
                    <dt>最近检查</dt>
                    <dd>{time(state.checkedAt)}</dd>
                  </div>
                  <div>
                    <dt>最近连接成功</dt>
                    <dd>{time(state.lastSuccessAt)}</dd>
                  </div>
                </dl>
              </Card>
            )}
          </div>
        </ViewSwap>
      </div>
    </main>
  )
}
