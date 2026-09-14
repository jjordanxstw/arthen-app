import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Copy, ImageOff, Images, Search, Upload } from "lucide-react"
import { type DragEvent, useRef, useState } from "react"
import { MediaGrid, MediaGridSkeleton } from "@/components/MediaGrid"
import {
  Button,
  ConfirmButton,
  Dialog,
  DialogContent,
  EmptyState,
  Field,
  Input,
  PageHeader,
  QueryView,
  Skeleton,
  Tooltip,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { api, putFile } from "@/lib/api"
import { mediaUrl } from "@/lib/image"
import { type MediaRow, mediaListQuery } from "@/queries"

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/svg+xml"

/** Reads intrinsic dimensions so the library stores real width/height. */
const readDimensions = (file: File): Promise<{ width: number | null; height: number | null }> =>
  new Promise((resolve) => {
    if (!file.type.startsWith("image/")) return resolve({ width: null, height: null })
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve({ width: img.naturalWidth, height: img.naturalHeight })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve({ width: null, height: null })
    }
    img.src = url
  })

export function MediaScreen() {
  const queryClient = useQueryClient()
  const [q, setQ] = useState("")
  const term = useDebouncedValue(q.trim())
  const media = useQuery(mediaListQuery(term))
  const [selected, setSelected] = useState<MediaRow | null>(null)
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["media"] })
  const browse = () => fileRef.current?.click()

  const upload = async (file: File) => {
    setUploading(true)
    try {
      const presigned = await api.post<{ uploadUrl: string; key: string }>(
        "/v1/admin/media/presign",
        { filename: file.name, mime: file.type, sizeBytes: file.size },
      )
      await putFile(presigned.uploadUrl, file)
      const { width, height } = await readDimensions(file)
      await api.post("/v1/admin/media", {
        key: presigned.key,
        filename: file.name,
        mime: file.type,
        sizeBytes: file.size,
        width,
        height,
        alt: null,
      })
      toast(copy.common.saved)
      invalidate()
    } catch (error) {
      toast(error instanceof Error ? error.message : copy.media.uploadFailed, "error")
    } finally {
      setUploading(false)
    }
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    const file = Array.from(event.dataTransfer.files).find((f) => f.type.startsWith("image/"))
    if (file) upload(file)
  }

  return (
    <div className="screen" data-hook="media">
      <PageHeader
        title={copy.media.title}
        description={copy.media.subtitle}
        actions={
          <Button loading={uploading} onClick={browse}>
            <Upload />
            {uploading ? copy.media.uploading : copy.media.upload}
          </Button>
        }
      />
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) upload(file)
          e.target.value = ""
        }}
      />

      <section
        className="dropzone"
        aria-label={copy.media.upload}
        data-active={dragging || undefined}
        aria-busy={uploading || undefined}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <Images aria-hidden="true" />
        <span className="inline">
          {copy.media.dropHint}
          <Button variant="ghost" size="sm" onClick={browse}>
            {copy.media.browse}
          </Button>
        </span>
      </section>

      <Input
        type="search"
        className="media-search"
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
              title={term ? copy.common.noResults : copy.media.empty}
              description={term ? undefined : copy.media.emptyHint}
              action={
                term ? undefined : (
                  <Button variant="secondary" onClick={browse}>
                    <Upload />
                    {copy.media.upload}
                  </Button>
                )
              }
            />
          ) : (
            <MediaGrid items={data.items} onSelect={setSelected} selectedId={selected?.id} />
          )
        }
      </QueryView>

      {selected ? (
        <MediaDetailDialog
          row={selected}
          onClose={() => setSelected(null)}
          onChanged={() => {
            invalidate()
            setSelected(null)
          }}
        />
      ) : null}
    </div>
  )
}

function MediaDetailDialog({
  row,
  onClose,
  onChanged,
}: {
  row: MediaRow
  onClose: () => void
  onChanged: () => void
}) {
  const [alt, setAlt] = useState(row.alt ?? "")
  const altDirty = alt !== (row.alt ?? "")
  const usage = useQuery({
    queryKey: ["media-usage", row.id],
    queryFn: () => api.get<{ usage: string[] }>(`/v1/admin/media/${row.id}/usage`),
  })
  const saveAlt = useMutation({
    mutationFn: () => api.patch(`/v1/admin/media/${row.id}`, { alt }),
    onSuccess: () => {
      toast(copy.common.saved)
      onChanged()
    },
    onError: (error) => toast(error.message, "error"),
  })
  const remove = useMutation({
    mutationFn: () => api.del(`/v1/admin/media/${row.id}`),
    onSuccess: onChanged,
    onError: (error) => toast(error.message, "error"),
  })

  const copyKey = () => {
    navigator.clipboard.writeText(row.r2Key)
    toast(copy.common.copied)
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        size="lg"
        title={row.filename}
        footer={
          <>
            <ConfirmButton
              variant="ghost"
              title={copy.common.confirmDeleteTitle}
              description={`${copy.common.confirmDeleteBody(row.filename)} ${copy.media.deleteWarn}`}
              confirmLabel={copy.common.delete}
              onConfirm={() => remove.mutateAsync()}
            >
              {copy.common.delete}
            </ConfirmButton>
            <Button
              disabled={!altDirty}
              loading={saveAlt.isPending}
              onClick={() => saveAlt.mutate()}
            >
              {copy.common.save}
            </Button>
          </>
        }
      >
        <div className="media-detail">
          <img
            src={mediaUrl(row.r2Key)}
            alt={row.alt ?? row.filename}
            className="media-detail__preview"
          />
          <div className="form">
            <dl className="kv">
              <dt>{copy.media.key}</dt>
              <dd className="inline">
                <span className="mono media-detail__key">{row.r2Key}</span>
                <Tooltip content={copy.common.copyKey}>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={copy.common.copyKey}
                    onClick={copyKey}
                  >
                    <Copy />
                  </Button>
                </Tooltip>
              </dd>
              <dt>{copy.media.dimensions}</dt>
              <dd className="num">
                {row.width && row.height ? `${row.width}×${row.height}` : copy.common.none}
              </dd>
              <dt>{copy.media.mime}</dt>
              <dd className="mono">{row.mime}</dd>
            </dl>

            <Field label={copy.media.alt} hint={copy.media.altHint}>
              <Input value={alt} onChange={(e) => setAlt(e.target.value)} />
            </Field>

            <div className="stack">
              <h3 className="media-detail__heading">{copy.media.usage}</h3>
              {usage.isPending ? (
                <Skeleton height="2rem" />
              ) : usage.data && usage.data.usage.length > 0 ? (
                <ul className="media-detail__usage">
                  {usage.data.usage.map((entry) => (
                    <li key={entry}>{entry}</li>
                  ))}
                </ul>
              ) : (
                <p className="muted">{copy.media.usageNone}</p>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
