import type { KeyboardEvent, ReactNode } from 'react'
import { Button } from './Button'
import './tabs.css'

export type TabItem<T extends string = string> = {
  value: T
  label: ReactNode
  id?: string
  disabled?: boolean
}

export type TabsProps<T extends string = string> = {
  items: readonly TabItem<T>[]
  value: T
  onChange: (value: T) => boolean | void
  label: string
  semantic?: 'tablist' | 'nav'
  panelId?: string
  disabled?: boolean
  idPrefix?: string
  className?: string
}

export function Tabs<T extends string = string>({
  items,
  value,
  onChange,
  label,
  semantic = 'nav',
  panelId,
  disabled,
  idPrefix,
  className,
}: TabsProps<T>) {
  const containerClass = className ? `studio-tabs ${className}` : 'studio-tabs'

  function itemId(item: TabItem<T>) {
    return item.id ?? (idPrefix ? `${idPrefix}${item.value}` : undefined)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (semantic !== 'tablist') return
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const total = items.length
    if (!total) return
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? total - 1
          : event.key === 'ArrowRight'
            ? (index + 1) % total
            : (index - 1 + total) % total
    const next = items[nextIndex]
    if (!next || disabled || next.disabled) return
    if (onChange(next.value) !== false) {
      const nextId = itemId(next)
      if (nextId) document.getElementById(nextId)?.focus()
    }
  }

  const buttons = items.map((item, index) => {
    const active = item.value === value
    const itemDisabled = Boolean(disabled || item.disabled)
    const id = itemId(item)
    const tabClass = active ? 'studio-tab active' : 'studio-tab'
    if (semantic === 'tablist') {
      return (
        <Button
          variant="unstyled"
          key={item.value}
          id={id}
          type="button"
          role="tab"
          aria-selected={active}
          aria-controls={panelId}
          tabIndex={active ? 0 : -1}
          disabled={itemDisabled}
          className={tabClass}
          onClick={() => onChange(item.value)}
          onKeyDown={(event) => handleKeyDown(event, index)}
        >
          {item.label}
        </Button>
      )
    }
    return (
      <Button
        variant="unstyled"
        key={item.value}
        id={id}
        type="button"
        aria-current={active ? 'page' : undefined}
        disabled={itemDisabled}
        className={tabClass}
        onClick={() => onChange(item.value)}
      >
        {item.label}
      </Button>
    )
  })

  if (semantic === 'tablist') {
    return (
      <div className={containerClass} role="tablist" aria-label={label}>
        {buttons}
      </div>
    )
  }

  return (
    <nav className={containerClass} aria-label={label}>
      {buttons}
    </nav>
  )
}
