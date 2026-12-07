import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { defaultUrlTransform } from 'react-markdown'
import { Button } from '../../../shared/ui/Button'
import { Feedback } from '../../../shared/ui/Feedback'
import { MarkdownMessage } from '../../../shared/ui/MarkdownMessage'
import { errorMessage } from '../../../shared/lib/errors'
import { getTrashPreview } from '../api'
import { previewImageUrl } from '../previewImageUrl'
import type { TrashItem, TrashPreview } from '../types'

function PreviewImage({ src, alt, title }: { src?: string | Blob; alt?: string; title?: string }) {
  if (typeof src !== 'string' || !src) return <span>{alt}</span>
  return (
    <img src={previewImageUrl(src)} alt={alt ?? ''} title={title} referrerPolicy="no-referrer" />
  )
}

export function TrashPreviewDialog({
  item,
  opener,
  onClose,
}: {
  item: TrashItem
  opener: HTMLButtonElement
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [detail, setDetail] = useState<TrashPreview | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useLayoutEffect(() => {
    const modal = dialog.current!
    const list = opener.closest('ul')
    const scrollTop = list?.scrollTop ?? 0
    modal.showModal()
    return () => {
      modal.close()
      opener.focus({ preventScroll: true })
      if (list) list.scrollTop = scrollTop
    }
  }, [opener])

  useEffect(() => {
    const controller = new AbortController()
    void getTrashPreview(item.id, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setDetail(value)
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(errorMessage(cause))
      })
    return () => controller.abort()
  }, [item.id, attempt])

  const title =
    (detail ? detail.title : item.title) || (item.type === 'POST' ? '无标题帖子' : '无标题文章')
  return (
    <dialog
      ref={dialog}
      className="trash-preview-dialog"
      aria-labelledby="trash-preview-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <header>
        <h2 id="trash-preview-title">{title}</h2>
        <Button onClick={onClose}>关闭</Button>
      </header>
      <div className="trash-preview-body">
        {error ? (
          <Feedback
            tone="error"
            onRetry={() => {
              setError('')
              setAttempt((value) => value + 1)
            }}
          >
            {error}
          </Feedback>
        ) : detail ? (
          <>
            {detail.coverUrl && (
              <PreviewImage src={defaultUrlTransform(detail.coverUrl)} alt="封面" />
            )}
            {detail.bodyMarkdown.trim() ? (
              <MarkdownMessage content={detail.bodyMarkdown} image={PreviewImage} />
            ) : (
              <p className="trash-preview-status">暂无正文。</p>
            )}
          </>
        ) : (
          <p className="trash-preview-status" role="status">
            正在读取正文…
          </p>
        )}
      </div>
    </dialog>
  )
}
