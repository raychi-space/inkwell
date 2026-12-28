import { Feedback } from '../shared/ui/Feedback'
import { Button } from '../shared/ui/Button'
import { Tabs } from '../shared/ui/Tabs'
import { ViewSwap } from '../shared/ui/ViewSwap'
import { useEffect, useState } from 'react'
import { AgentSettings } from '../features/ai/AgentSettings'
import { ReadingModels } from '../features/reading/ReadingModels'
import { readingIntegration } from '../features/reading/api'
import { PageHeader } from '../shared/ui/PageHeader'
import { errorMessage } from '../shared/lib/errors'

const ASSISTANT_TABS = [
  { value: 'writing', label: '写作助手' },
  { value: 'reading', label: '精选模型' },
] as const

type Props = {
  initialTab: 'writing' | 'reading'
  dirty: boolean
  pending: boolean
  onDirtyChange: (value: boolean) => void
  onBusyChange: (value: boolean) => void
}
export function AssistantManagement(p: Props) {
  const [tab, setTab] = useState(p.initialTab)
  const [configured, setConfigured] = useState<boolean | null>(null)
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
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
  }, [revision])
  const navigation = (
    <Tabs
      label="助手管理页签"
      items={ASSISTANT_TABS}
      value={tab}
      disabled={p.pending}
      onChange={(key) => {
        if (key !== tab && (!p.dirty || window.confirm('当前配置尚未保存，确定放弃吗？')))
          setTab(key)
      }}
    />
  )
  return tab === 'writing' ? (
    <AgentSettings
      navigation={navigation}
      onDirtyChange={p.onDirtyChange}
      onBusyChange={p.onBusyChange}
    />
  ) : (
    <main className="workspace studio-page management-page">
      <PageHeader
        title="助手管理"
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
