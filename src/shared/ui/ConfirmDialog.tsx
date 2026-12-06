import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Button } from './Button'
import './confirm-dialog.css'

export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  cancelLabel = '取消',
  onCancel,
  onConfirm,
  danger = false,
}: {
  title: string
  children: ReactNode
  confirmLabel: string
  cancelLabel?: string
  onCancel: () => void
  onConfirm: () => void
  danger?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const element = dialog.current!
    const trigger = document.activeElement
    element.showModal()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])
  return (
    <dialog
      className="management-dialog studio-confirm-dialog"
      ref={dialog}
      aria-labelledby={id}
      aria-describedby={id + '-message'}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return
        const buttons = event.currentTarget.querySelectorAll('button')
        const first = buttons[0],
          last = buttons[buttons.length - 1]
        const destination =
          event.shiftKey && event.target === first
            ? last
            : !event.shiftKey && event.target === last
              ? first
              : null
        if (destination) {
          event.preventDefault()
          destination.focus()
        }
      }}
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
    >
      <h2 id={id}>{title}</h2>
      <p id={id + '-message'}>{children}</p>
      <div className="actions">
        <Button autoFocus type="button" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button type="button" variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  )
}
