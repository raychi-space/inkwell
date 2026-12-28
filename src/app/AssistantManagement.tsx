import { Tabs } from '../shared/ui/Tabs'
import { ViewSwap } from '../shared/ui/ViewSwap'
import { useState } from 'react'
import { AgentSettings } from '../features/ai/AgentSettings'
import { ProviderSettings } from '../features/ai/ProviderSettings'
import { PageHeader } from '../shared/ui/PageHeader'

const AGENT_TABS = [
  { value: 'writing', label: '网站Agent' },
  { value: 'providers', label: '模型服务商' },
] as const

type Props = {
  initialTab: 'writing' | 'providers'
  dirty: boolean
  pending: boolean
  onDirtyChange: (value: boolean) => void
  onBusyChange: (value: boolean) => void
}

export function AssistantManagement(p: Props) {
  const [tab, setTab] = useState<'writing' | 'providers'>(p.initialTab)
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
  return tab === 'writing' ? (
    <AgentSettings
      navigation={navigation}
      onDirtyChange={p.onDirtyChange}
      onBusyChange={p.onBusyChange}
    />
  ) : (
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
