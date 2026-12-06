import { Button } from './Button'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

/**
 * Disclosure menu for secondary actions. Items stay mounted while closed so an
 * in-flight export or an opened dialog keeps its state; dialogs portal out of
 * the panel themselves.
 */
export function MoreMenu({
  label = '更多操作',
  children,
}: {
  label?: string
  children: ReactNode
}) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  function items() {
    return [
      ...(panel.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []),
    ]
  }
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    items()[0]?.focus()
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!root.current?.contains(event.target as Node)) return
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        setOpen(true)
      }
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }
    if (event.key === 'Tab') {
      close()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    const enabled = items()
    if (!enabled.length) return
    event.preventDefault()
    const current = enabled.indexOf(document.activeElement as HTMLElement)
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? enabled.length - 1
          : current < 0
            ? 0
            : (current + (event.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length
    enabled[next]?.focus()
  }

  return (
    <div className="more-menu" ref={root} onKeyDown={keyDown}>
      <Button
        ref={trigger}
        variant="secondary"
        className="more-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        {label}
      </Button>
      <div
        ref={panel}
        id={id}
        role="menu"
        aria-label={label}
        className="more-menu-panel"
        hidden={!open}
        onClick={(event) => {
          const item = (event.target as HTMLElement).closest<HTMLButtonElement>('[role="menuitem"]')
          if (item && !item.disabled) close()
        }}
      >
        {children}
      </div>
    </div>
  )
}
