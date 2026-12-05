import { useState } from 'react'
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog'

export function useConfigSwitch(busy: boolean) {
  const [pendingChoice, setPendingChoice] = useState<{ label: string; action: () => void } | null>(
    null,
  )
  function choose(dirty: boolean, label: string, action: () => void) {
    if (busy) return
    if (dirty) setPendingChoice({ label, action })
    else action()
  }
  const dialog = pendingChoice && (
    <ConfirmDialog
      title="保留当前修改？"
      cancelLabel="返回编辑"
      confirmLabel="放弃修改并切换"
      onCancel={() => setPendingChoice(null)}
      onConfirm={() => {
        setPendingChoice(null)
        pendingChoice.action()
      }}
    >
      当前{pendingChoice.label}有未保存的修改，继续切换会放弃这些修改。
    </ConfirmDialog>
  )
  return { choose, dialog }
}
