import { mediaUrl } from "@/lib/image"
import type { MediaRow } from "@/queries"
import { Skeleton } from "./ui"

/** Thumbnail grid shared by the media screen and the picker dialog. */
export function MediaGrid({
  items,
  onSelect,
  selectedId,
}: {
  items: MediaRow[]
  onSelect: (row: MediaRow) => void
  selectedId?: string
}) {
  return (
    <ul className="media-grid">
      {items.map((row) => (
        <li key={row.id}>
          <button
            type="button"
            className="media-cell"
            data-selected={row.id === selectedId || undefined}
            onClick={() => onSelect(row)}
          >
            <img src={mediaUrl(row.r2Key)} alt={row.alt ?? row.filename} loading="lazy" />
            <span className="media-cell__name">{row.filename}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function MediaGridSkeleton({ cells = 12 }: { cells?: number }) {
  return (
    <ul className="media-grid" aria-busy="true">
      {Array.from({ length: cells }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: decorative cells
        <li key={i}>
          <Skeleton aspectRatio="1" />
        </li>
      ))}
    </ul>
  )
}
