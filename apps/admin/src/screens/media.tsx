import { Button, Dialog, Field, Input, Skeleton, toast } from "@arthen/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { type MediaRow, useMediaList } from "@/components/MediaPicker"
import { ConfirmButton, LoadError, ScreenHeader } from "@/components/shared"
import { copy } from "@/copy"
import { api, putFile } from "@/lib/api"
import { mediaUrl } from "@/lib/image"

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
  const media = useMediaList(q)
  const [selected, setSelected] = useState<MediaRow | null>(null)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["media"] })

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
      toast(error instanceof Error ? error.message : "Upload failed", "error")
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="adm-screen" data-hook="media">
      <ScreenHeader title={copy.media.title}>
        <Button size="sm" loading={uploading} onClick={() => fileRef.current?.click()}>
          {uploading ? copy.media.uploading : copy.media.upload}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/svg+xml"
          className="ui-visually-hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) upload(file)
            e.target.value = ""
          }}
        />
      </ScreenHeader>

      <Input
        type="search"
        placeholder={copy.common.search}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="adm-media-search"
      />

      {media.isPending ? (
        <Skeleton height="16rem" />
      ) : media.isError ? (
        <LoadError retry={() => media.refetch()} />
      ) : media.data.items.length === 0 ? (
        <p className="adm-muted">{copy.common.emptyTable}</p>
      ) : (
        <ul className="adm-media-grid">
          {media.data.items.map((row) => (
            <li key={row.id}>
              <button type="button" className="adm-media-cell" onClick={() => setSelected(row)}>
                <img src={mediaUrl(row.r2Key)} alt={row.alt ?? row.filename} loading="lazy" />
                <span className="adm-media-cell-name">{row.filename}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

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

  return (
    <Dialog open onClose={onClose} title={row.filename} className="adm-wide-dialog">
      <div className="adm-media-detail">
        <img
          src={mediaUrl(row.r2Key)}
          alt={row.alt ?? row.filename}
          className="adm-media-preview"
        />
        <div className="adm-form">
          <p className="adm-muted">
            {copy.media.key}: <code className="adm-mono">{row.r2Key}</code>{" "}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                navigator.clipboard.writeText(row.r2Key)
                toast(copy.common.copied)
              }}
            >
              {copy.common.copyKey}
            </Button>
          </p>
          <p className="adm-muted">
            {copy.media.dimensions}:{" "}
            {row.width && row.height ? `${row.width}×${row.height}` : copy.common.none} · {row.mime}
          </p>
          <Field label={copy.media.alt}>
            {(props) => <Input {...props} value={alt} onChange={(e) => setAlt(e.target.value)} />}
          </Field>
          <div>
            <p className="adm-panel-title">{copy.media.usage}</p>
            {usage.isPending ? (
              <Skeleton height="2rem" />
            ) : usage.data && usage.data.usage.length > 0 ? (
              <ul className="adm-usage-list">
                {usage.data.usage.map((entry) => (
                  <li key={entry}>{entry}</li>
                ))}
              </ul>
            ) : (
              <p className="adm-muted">{copy.media.usageNone}</p>
            )}
          </div>
          <div className="adm-btn-row">
            <Button loading={saveAlt.isPending} onClick={() => saveAlt.mutate()}>
              {copy.common.save}
            </Button>
            <ConfirmButton
              label={copy.common.delete}
              title={copy.common.confirmDeleteTitle}
              body={`${copy.common.confirmDeleteBody(row.filename)} ${copy.media.deleteWarn}`}
              onConfirm={() => remove.mutateAsync()}
            />
          </div>
        </div>
      </div>
    </Dialog>
  )
}
