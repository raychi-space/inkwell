import type { ReactNode } from 'react'
import { ThemePicker } from './ThemePicker'

export function PageHeader({
  title,
  subtitle,
  actions,
  actionsLabel,
}: {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  actionsLabel?: string
}) {
  return (
    <header className="studio-head dashboard-head has-theme-control">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && (
        <div className="create-actions" aria-label={actionsLabel}>
          {actions}
        </div>
      )}
      <ThemePicker />
    </header>
  )
}
