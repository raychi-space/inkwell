import { Button } from '../../../shared/ui/Button'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { changePassword } from '../api'
import { passwordValidationIssue, type PasswordIssue } from '../passwordValidation'
import { errorMessage } from '../../../shared/lib/errors'
import { Field } from '../../../shared/ui/Field'
import { Input } from '../../../shared/ui/Input'
import { PageHeader } from '../../../shared/ui/PageHeader'

export function ChangePassword({
  onComplete,
  onCancel,
  embedded = false,
  disabled = false,
  beforeSubmit,
  onDirtyChange,
  onBusyChange,
}: {
  onComplete: () => void
  onCancel: () => void
  embedded?: boolean
  disabled?: boolean
  beforeSubmit?: () => boolean
  onDirtyChange?: (value: boolean) => void
  onBusyChange?: (value: boolean) => void
}) {
  const [newPasswordEdited, setNewPasswordEdited] = useState(false)
  const [confirmationEdited, setConfirmationEdited] = useState(false)
  const [notice, setNotice] = useState('')
  const [issue, setIssue] = useState<PasswordIssue | null>(null)
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)

  useEffect(() => {
    onDirtyChange?.(newPasswordEdited || confirmationEdited)
    return () => onDirtyChange?.(false)
  }, [newPasswordEdited, confirmationEdited, onDirtyChange])
  useEffect(() => {
    onBusyChange?.(busy)
    return () => onBusyChange?.(false)
  }, [busy, onBusyChange])

  function clearIssue(field: PasswordIssue['field']) {
    setIssue((current) => (current?.field === field ? null : current))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || disabled) return
    const form = event.currentTarget
    const data = new FormData(form)
    const currentPassword = String(data.get('currentPassword') ?? '')
    const newPassword = String(data.get('newPassword') ?? '')
    const confirmation = String(data.get('confirmation') ?? '')
    // Verification input, including autofill of the old password, is not a password change.
    setNewPasswordEdited(Boolean(newPassword))
    setConfirmationEdited(Boolean(confirmation))
    const validation = passwordValidationIssue(currentPassword, newPassword, confirmation)
    if (validation) {
      // Field problems stay with their field; only server failures use the notice below.
      setNotice('')
      setIssue(validation)
      const field = form.elements.namedItem(validation.field)
      if (field instanceof HTMLElement) field.focus()
      return
    }
    if (beforeSubmit && !beforeSubmit()) return
    submitting.current = true
    setBusy(true)
    setIssue(null)
    setNotice('')
    try {
      await changePassword(currentPassword, newPassword)
      setNewPasswordEdited(false)
      setConfirmationEdited(false)
      onComplete()
    } catch (error) {
      setNotice(errorMessage(error))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  const form = (
    <form
      className={embedded ? 'personal-setting-editor' : 'dashboard-card password-form'}
      aria-label="密码设置"
      onSubmit={submit}
    >
      <p className={embedded ? 'personal-setting-help' : 'settings-help'}>
        修改成功后，所有设备的登录都会失效，请使用新密码重新登录。
      </p>
      <fieldset
        className={embedded ? 'personal-setting-fieldset' : undefined}
        disabled={busy || disabled}
      >
        <Field
          label="当前密码"
          error={issue?.field === 'currentPassword' ? issue.message : undefined}
          errorRole="alert"
        >
          {(control) => (
            <Input
              {...control}
              autoFocus={embedded}
              type="password"
              autoComplete="current-password"
              required
              maxLength={72}
              name="currentPassword"
              onChange={() => clearIssue('currentPassword')}
            />
          )}
        </Field>
        <Field
          label="新密码"
          hint="至少 12 个字符；最多 72 个 UTF-8 字节，中文等字符会占用多个字节。"
          error={issue?.field === 'newPassword' ? issue.message : undefined}
          errorRole="alert"
        >
          {(control) => (
            <Input
              {...control}
              type="password"
              autoComplete="new-password"
              required
              maxLength={72}
              name="newPassword"
              onChange={({ currentTarget: input }) => {
                setNewPasswordEdited(Boolean(input.value) && !input.matches(':autofill'))
                clearIssue('newPassword')
              }}
            />
          )}
        </Field>
        <Field
          label="确认新密码"
          error={issue?.field === 'confirmation' ? issue.message : undefined}
          errorRole="alert"
        >
          {(control) => (
            <Input
              {...control}
              type="password"
              autoComplete="new-password"
              required
              maxLength={72}
              name="confirmation"
              onChange={({ currentTarget: input }) => {
                setConfirmationEdited(Boolean(input.value) && !input.matches(':autofill'))
                clearIssue('confirmation')
              }}
            />
          )}
        </Field>
      </fieldset>
      {notice && (
        <p role="alert" className="notice error">
          {notice}
        </p>
      )}
      <div className={embedded ? 'personal-setting-actions' : 'actions'}>
        <Button variant="secondary" type="button" disabled={busy || disabled} onClick={onCancel}>
          取消
        </Button>
        <Button variant="primary" className="primary" disabled={busy || disabled} type="submit">
          {busy ? '正在修改…' : '修改密码并退出'}
        </Button>
      </div>
    </form>
  )

  if (embedded) return form

  return (
    <main className="workspace studio-page">
      <PageHeader title="修改密码" />
      {form}
    </main>
  )
}
