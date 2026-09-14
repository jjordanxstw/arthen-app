import { ChevronLeft, ChevronRight } from "lucide-react"
import { copy } from "@/copy"
import { Button } from "./button"

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number
  pageSize: number
  total: number
  onPage: (page: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (pages <= 1) return null
  const first = (page - 1) * pageSize + 1
  const last = Math.min(total, page * pageSize)
  return (
    <nav className="pagination" aria-label={copy.common.page}>
      <span className="pagination__info num">{copy.common.pageRange(first, last, total)}</span>
      <div className="pagination__controls">
        <Button
          variant="outline"
          size="icon-sm"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          aria-label={copy.common.prev}
        >
          <ChevronLeft />
        </Button>
        <span className="pagination__page num">
          {page} / {pages}
        </span>
        <Button
          variant="outline"
          size="icon-sm"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          aria-label={copy.common.next}
        >
          <ChevronRight />
        </Button>
      </div>
    </nav>
  )
}
