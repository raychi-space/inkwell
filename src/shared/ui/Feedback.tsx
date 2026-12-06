import type { ReactNode } from 'react'
import { Button } from './Button'
import './feedback.css'

export function Feedback({
  children,
  tone = 'status',
  onRetry,
  retryLabel = '重试',
  busy,
  className = '',
}: {
  children: ReactNode
  tone?: 'status' | 'error'
  onRetry?: () => void
  retryLabel?: string
  busy?: boolean
  className?: string
}) {
  return (
    <div className={`notice studio-feedback ${tone === 'error' ? 'error' : ''} ${className}`}>
      <p role={tone === 'error' ? 'alert' : 'status'}>{children}</p>
      {onRetry && (
        <Button type="button" disabled={busy} onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  )
}
