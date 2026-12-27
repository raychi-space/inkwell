import { Textarea } from '../../../shared/ui/Textarea'
import { Input } from '../../../shared/ui/Input'
import { Button } from '../../../shared/ui/Button'
import { useEffect, useRef, type ReactNode } from 'react'

type Fields = { title: string; summary: string; slug: string }
const phaseMessages: Record<string, string> = {
  saving: '正在保存工作稿…',
  generating: '正在生成标题、摘要和地址别名，请稍候…',
  publishing: '正在提交发布…',
  'reading-conflict': '工作稿已有新版本，正在读取最新工作稿…',
  conflict: '工作稿已有新版本。可先复制要保留的输入，再载入最新工作稿核对。',
}

export function PublicationDialog({
  fields,
  children,
  article = true,
  taxonomyBusy = false,
  phase,
  canLoadLatest,
  onRetryConflictRead,
  onReload,
  error,
  slugInvalid,
  pending,
  addressLocked,
  confirmingDiscard = false,
  onChange,
  onClose,
  onDiscard,
  onKeepEditing,
  onRetry,
  onSubmit,
}: {
  children?: ReactNode
  article?: boolean
  taxonomyBusy?: boolean
  fields: Fields
  canLoadLatest: boolean
  onRetryConflictRead: () => void
  onReload: () => void
  phase: string
  error: string
  slugInvalid: boolean
  pending: boolean
  addressLocked: boolean
  /** Session-local preview edits exist; closing needs an explicit discard. */
  confirmingDiscard?: boolean
  onChange: (fields: Fields) => void
  onClose: () => void
  onDiscard: () => void
  onKeepEditing: () => void
  onRetry: () => void
  onSubmit: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const conflictAction = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    if (confirmingDiscard) return
    if (phase === 'conflict') conflictAction.current?.focus()
    if (phase === 'ready')
      dialog.current
        ?.querySelector<HTMLElement>(article ? '#publication-heading' : 'button[type="submit"]')
        ?.focus()
  }, [phase, confirmingDiscard, article])
  useEffect(() => {
    if (slugInvalid && phase === 'ready')
      dialog.current?.querySelector<HTMLInputElement>('#publication-slug')?.focus()
  }, [phase, slugInvalid])
  return (
    <dialog
      className="publication-dialog"
      ref={dialog}
      aria-labelledby="publication-title"
      onCancel={(event) => {
        event.preventDefault()
        if (confirmingDiscard) onKeepEditing()
        else if (!pending) onClose()
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <h2 id="publication-title">发布预览</h2>
        <p role="status">{phaseMessages[phase] ?? '检查并编辑以下信息，确认后才会对外发布。'}</p>
        <fieldset disabled={pending || confirmingDiscard}>
          {article ? (
            <>
              <label htmlFor="publication-heading">
                发布标题
                <Input
                  required
                  id="publication-heading"
                  maxLength={200}
                  value={fields.title}
                  onChange={(e) => onChange({ ...fields, title: e.target.value })}
                />
              </label>
              <label htmlFor="publication-summary">
                摘要
                <Textarea
                  required
                  id="publication-summary"
                  rows={5}
                  maxLength={600}
                  value={fields.summary}
                  onChange={(e) => onChange({ ...fields, summary: e.target.value })}
                />
              </label>
              <label htmlFor="publication-slug">
                地址别名
                <Input
                  required
                  id="publication-slug"
                  maxLength={120}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  aria-invalid={slugInvalid || undefined}
                  aria-describedby={
                    slugInvalid
                      ? 'publication-slug-hint publication-error'
                      : 'publication-slug-hint'
                  }
                  readOnly={addressLocked}
                  value={fields.slug}
                  onChange={(e) => onChange({ ...fields, slug: e.target.value })}
                />
              </label>
              <small id="publication-slug-hint">
                {addressLocked
                  ? '已发布文章保留原地址，旧链接继续可用。'
                  : '默认取英文标题前五个单词，以连字符连接。可使用小写字母、数字和连字符。'}
              </small>
            </>
          ) : (
            <small id="publication-slug-hint">
              确认后发布到帖子时间线，正文中的 #标签 会自动同步到标签目录。
            </small>
          )}
          {children}
        </fieldset>
        {error && (
          <p role="alert" id="publication-error" className="notice">
            {error}
          </p>
        )}
        {confirmingDiscard ? (
          <div className="actions discard-actions" role="group" aria-label="放弃预览修改">
            <p>预览中的修改尚未发布。放弃后已保存的工作稿保持不变。</p>
            <Button variant="secondary" type="button" autoFocus onClick={onKeepEditing}>
              继续编辑
            </Button>
            <Button variant="danger" type="button" onClick={onDiscard}>
              放弃修改
            </Button>
          </div>
        ) : (
          <div className="actions">
            <Button variant="secondary" type="button" disabled={pending} onClick={onClose}>
              取消
            </Button>
            {phase === 'conflict' && (
              <Button
                ref={conflictAction}
                type="button"
                onClick={canLoadLatest ? onReload : onRetryConflictRead}
              >
                {canLoadLatest ? '载入最新工作稿' : '重试读取最新工作稿'}
              </Button>
            )}
            {(phase === 'failed' || phase === 'save-failed') && (
              <Button variant="secondary" type="button" onClick={onRetry}>
                {phase === 'save-failed' ? '重试保存' : '重新生成'}
              </Button>
            )}
            <Button
              variant="primary"
              className="primary"
              type="submit"
              disabled={pending || taxonomyBusy || phase !== 'ready'}
            >
              确认发布
            </Button>
          </div>
        )}
      </form>
    </dialog>
  )
}
