import { Button } from './Button'
import './pagination.css'

type Props = {
  label: string
  page: number
  pageSize: number
  total: number
  busy: boolean
  onPage: (page: number) => void
}

export function Pagination({ label, page, pageSize, total, busy, onPage }: Props) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const first = (page - 1) * pageSize + 1
  const last = Math.min(page * pageSize, total)
  return (
    <nav className="studio-pagination" aria-label={label}>
      <span className="page-range">
        {first <= last ? `${first}–${last} / ${total} 条` : `共 ${total} 条`}
      </span>
      <Button disabled={busy || page <= 1} onClick={() => onPage(Math.min(page - 1, pages))}>
        上一页
      </Button>
      <span className="page-number" aria-label={`第 ${page} 页，共 ${pages} 页`}>
        {page > pages ? '此页已空' : `${page} / ${pages} 页`}
      </span>
      <Button disabled={busy || page >= pages} onClick={() => onPage(page + 1)}>
        下一页
      </Button>
    </nav>
  )
}
