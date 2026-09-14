import { useQuery } from "@tanstack/react-query"
import { ImageOff, Search } from "lucide-react"
import { useState } from "react"
import { copy } from "@/copy"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { type MediaRow, mediaListQuery } from "@/queries"
import { MediaGrid, MediaGridSkeleton } from "./MediaGrid"
import { Dialog, DialogContent, EmptyState, Input, QueryView } from "./ui"

/** Pick an image from the media library (products, homepage, settings). */
export function MediaPicker({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (row: MediaRow) => void
}) {
  const [q, setQ] = useState("")
  const media = useQuery(mediaListQuery(useDebouncedValue(q)))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" title={copy.media.pickTitle} description={copy.media.pickHint}>
        <div className="form">
          <Input
            type="search"
            leadingIcon={<Search />}
            placeholder={copy.common.search}
            aria-label={copy.common.search}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <QueryView query={media} skeleton={<MediaGridSkeleton />}>
            {(data) =>
              data.items.length === 0 ? (
                <EmptyState
                  icon={<ImageOff />}
                  title={copy.media.empty}
                  description={copy.media.emptyHint}
                />
              ) : (
                <MediaGrid
                  items={data.items}
                  onSelect={(row) => {
                    onPick(row)
                    onOpenChange(false)
                  }}
                />
              )
            }
          </QueryView>
        </div>
      </DialogContent>
    </Dialog>
  )
}
