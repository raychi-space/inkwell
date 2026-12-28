import { Button } from '../shared/ui/Button'
import { Feedback } from '../shared/ui/Feedback'
import { Tabs } from '../shared/ui/Tabs'
import { ViewSwap } from '../shared/ui/ViewSwap'
import { useEffect, useState } from 'react'
import { AgentSettings } from '../features/ai/AgentSettings'
import { ProviderSettings } from '../features/ai/ProviderSettings'
import { ReadingModels } from '../features/reading/ReadingModels'
import { readingIntegration } from '../features/reading/api'
import { PageHeader } from '../shared/ui/PageHeader'
import { errorMessage } from '../shared/lib/errors'

const AGENT_TABS = [
  { value: 'writing', label: '网站Agent' },
  { value: 'providers', label: '模型服务商' },
  { value: 'reading', label: '精选模型' },
] as const

type AgentTab = (typeof AGENT_TABS)[number]['value']

type Props = {
  initialTab: AgentTab
  dirty: boolean
  pending: boolean
  onDirtyChange: (value: boolean) => void
  onBusyChange: (value: boolean) => void
}

export function AssistantManagement(p: Props) {
  const [tab, setTab] = useState<AgentTab>(p.initialTab)
  const [configured, setConfigured] = useState<boolean | null>(null)
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (tab !== 'reading') return
    let active = true
    setNotice('')
    void readingIntegration()
      .then((v) => {
        if (active) {
          setConfigured(v.mode === 'aihot' && !!v.managementConfigured)
          setNotice('')
        }
      })
      .catch((e) => {
        if (active) {
          setConfigured(null)
          setNotice(errorMessage(e))
        }
      })
    return () => {
      active = false
    }
  }, [tab, revision])

  const navigation = (
    <Tabs
      semantic="nav"
      label="Agent管理页签"
      items={AGENT_TABS}
      value={tab}
      disabled={p.pending}
      onChange={(key) => {
        if (key !== tab && (!p.dirty || window.confirm('当前配置尚未保存，确定放弃吗？')))
          setTab(key)
      }}
    />
  )

  if (tab === 'writing') {
    return (
      <AgentSettings
        navigation={navigation}
        onDirtyChange={p.onDirtyChange}
        onBusyChange={p.onBusyChange}
      />
    )
  }

  if (tab === 'providers') {
    return (
      <main className="workspace studio-page management-page">
        <PageHeader title="Agent管理" />
        {navigation}
        <ViewSwap swapKey="providers" className="studio-view-swap-fill">
          <div className="management-scroll agent-management-stack">
            <ProviderSettings onDirtyChange={p.onDirtyChange} onBusyChange={p.onBusyChange} />
          </div>
        </ViewSwap>
      </main>
    )
  }

  return (
    <main className="workspace studio-page management-page">
      <PageHeader
        title="Agent管理"
        actions={
          <Button
            variant="secondary"
            disabled={p.pending}
            onClick={() => {
              if (!p.dirty || window.confirm('当前配置尚未保存，确定放弃并刷新吗？'))
                setRevision((v) => v + 1)
            }}
          >
            手动刷新
          </Button>
        }
      />
      {navigation}
      <ViewSwap swapKey="reading" className="studio-view-swap-fill">
        <div className="management-scroll reading-management">
          {notice ? (
            <Feedback tone="error" onRetry={() => setRevision((v) => v + 1)}>
              {notice}
            </Feedback>
          ) : configured === null ? (
            <p>正在加载精选配置…</p>
          ) : configured ? (
            <ReadingModels refresh={revision} onDirty={p.onDirtyChange} onBusy={p.onBusyChange} />
          ) : (
            <p role="status">精选模型管理尚未配置。</p>
          )}
        </div>
      </ViewSwap>
    </main>
  )
}
