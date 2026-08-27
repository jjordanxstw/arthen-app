import { Button, Dialog, Input, Skeleton } from "@arthen/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { mediaUrl } from "@/lib/image"

export interface MediaRow {
  id: string
  r2Key: string
  filename: string
  mime: string
  width: number | null
  height: number | null
  alt: string | null
}

export function useMediaList(q: string) {
  return useQuery({
    queryKey: ["media", q],
    queryFn: () =>
      api.get<{ items: MediaRow[]; total: number }>(
        `/v1/admin/media?pageSize=60${q ? `&q=${encodeURIComponent(q)}` : ""}`,
      ),
  })
}

/** Pick an image from the media library (products, homepage, settings). */
export function MediaPicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean
  onClose: () => void
  onPick: (row: MediaRow) => void
}) {
  const [q, setQ] = useState("")
  const media = useMediaList(q)

  return (
    <Dialog open={open} onClose={onClose} title={copy.media.title} className="adm-media-picker">
      <div className="adm-form">
        <Input
          type="search"
          placeholder={copy.common.search}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {media.isPending ? (
          <Skeleton height="12rem" />
        ) : media.isError ? (
          <p className="adm-form-error">{copy.common.loadError}</p>
        ) : (
          <ul className="adm-media-grid adm-media-grid--picker">
            {media.data.items.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className="adm-media-cell"
                  onClick={() => {
                    onPick(row)
                    onClose()
                  }}
                >
                  <img src={mediaUrl(row.r2Key)} alt={row.alt ?? row.filename} loading="lazy" />
                  <span className="adm-media-cell-name">{row.filename}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button variant="ghost" onClick={onClose}>
          {copy.common.cancel}
        </Button>
      </div>
    </Dialog>
  )
}
