import type { ReactNode } from 'react'

export function ViewSwap({
  swapKey,
  className,
  children,
}: {
  swapKey: string
  className?: string
  children: ReactNode
}) {
  return (
    <div key={swapKey} className={className ? `studio-view-swap ${className}` : 'studio-view-swap'}>
      {children}
    </div>
  )
}
