import { Button, Dialog, IconGrip } from "@arthen/ui"
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import type { ReactNode } from "react"
import { useState } from "react"
import { copy } from "@/copy"

// ── Screen scaffolding ──────────────────────────────────────────────

export function ScreenHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="ad-screen-header">
      <h1 className="ad-screen-title">{title}</h1>
      {children ? <div className="ad-screen-actions">{children}</div> : null}
    </header>
  )
}

export function LoadError({ retry }: { retry: () => void }) {
  return (
    <div className="ad-load-error" role="alert">
      <p>{copy.common.loadError}</p>
      <Button variant="secondary" size="sm" onClick={retry}>
        {copy.common.retry}
      </Button>
    </div>
  )
}

// ── Confirm dialog (spec §12.2: every destructive action confirms) ──

export function ConfirmButton({
  label,
  title,
  body,
  onConfirm,
  variant = "danger",
  size = "sm",
}: {
  label: ReactNode
  title: string
  body: string
  onConfirm: () => void | Promise<unknown>
  variant?: "danger" | "secondary" | "ghost"
  size?: "sm" | "base"
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title}>
        <div className="ad-confirm">
          <p>{body}</p>
          <div className="ad-btn-row">
            <Button
              variant="danger"
              loading={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await onConfirm()
                  setOpen(false)
                } finally {
                  setBusy(false)
                }
              }}
            >
              {copy.common.confirm}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {copy.common.cancel}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  )
}

// ── Sortable list (drag reorder everywhere) ─────────────────────────

export function SortableList<T extends { id: string }>({
  items,
  onReorder,
  renderItem,
}: {
  items: T[]
  onReorder: (ids: string[]) => void
  renderItem: (item: T) => ReactNode
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = items.findIndex((item) => item.id === active.id)
    const newIndex = items.findIndex((item) => item.id === over.id)
    onReorder(arrayMove(items, oldIndex, newIndex).map((item) => item.id))
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <ul className="ad-sortable">
          {items.map((item) => (
            <SortableRow key={item.id} id={item.id}>
              {renderItem(item)}
            </SortableRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

function SortableRow({ id, children }: { id: string; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="ad-sortable-row"
      data-dragging={isDragging || undefined}
    >
      <button
        type="button"
        className="ad-drag-handle"
        aria-label={copy.common.dragHint}
        {...attributes}
        {...listeners}
      >
        <IconGrip size={16} />
      </button>
      <div className="ad-sortable-content">{children}</div>
    </li>
  )
}

// ── Pagination ──────────────────────────────────────────────────────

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
  return (
    <nav className="ad-pagination" aria-label={copy.common.page}>
      <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {copy.common.prev}
      </Button>
      <span className="ad-pagination-info">
        {copy.common.page} {page} {copy.common.of} {pages}
      </span>
      <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {copy.common.next}
      </Button>
    </nav>
  )
}
