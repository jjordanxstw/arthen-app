import { useMutation } from "@tanstack/react-query"
import { Download, Upload } from "lucide-react"
import { useState } from "react"
import { Button, Dialog, DialogContent, toast } from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"

/**
 * CSV import for quotas and stock.
 *
 * Parsed in the browser so the owner sees the row count before anything is
 * sent; the API applies quotas directly and pushes stock changes through the
 * ledger as adjustments, so the invariant that every stock change writes a
 * movement holds for imports too.
 */

interface ImportRow {
  sku: string
  quota?: number | null
  stock?: number
  priceMinor?: number | null
}

/** RFC-4180-enough: quoted cells, doubled quotes, CRLF or LF. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ",") {
      row.push(cell)
      cell = ""
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else cell += ch
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim()))
}

function toRows(text: string): ImportRow[] {
  const [header, ...body] = parseCsv(text.replace(/^﻿/, ""))
  if (!header) return []
  const col = (name: string) => header.findIndex((h) => h.trim().toLowerCase() === name)
  const iSku = col("sku")
  const iQuota = col("quota")
  const iStock = col("stock")
  const iPrice = col("price")
  if (iSku < 0) return []
  const num = (v: string | undefined) =>
    v === undefined || v.trim() === "" ? undefined : Number(v)
  return body
    .map((r) => {
      const sku = r[iSku]?.trim() ?? ""
      const quota = iQuota >= 0 ? num(r[iQuota]) : undefined
      const stock = iStock >= 0 ? num(r[iStock]) : undefined
      const price = iPrice >= 0 ? num(r[iPrice]) : undefined
      const row: ImportRow = { sku }
      if (quota !== undefined && !Number.isNaN(quota)) row.quota = quota
      if (stock !== undefined && !Number.isNaN(stock)) row.stock = stock
      if (price !== undefined && !Number.isNaN(price)) row.priceMinor = Math.round(price * 100)
      return row
    })
    .filter((r) => r.sku)
}

const TEMPLATE = "sku,quota,stock,price\r\nARTH-VRN-STN-M,22,,2690\r\n"

export function InventoryImport({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<ImportRow[]>([])
  const [failed, setFailed] = useState<{ sku: string; error: string }[]>([])

  const run = useMutation({
    mutationFn: () =>
      api.post<{ done: number; failed: { sku: string; error: string }[] }>(
        "/v1/admin/inventory/import",
        { rows },
      ),
    onSuccess: (data) => {
      toast(
        copy.inventory.importDone(data.done, data.failed.length),
        data.failed.length ? "error" : "success",
      )
      setFailed(data.failed)
      onDone()
      if (data.failed.length === 0) setOpen(false)
    },
    onError: (error: Error) => toast(error.message, "error"),
  })

  const pick = async (file: File | undefined) => {
    if (!file) return
    setRows(toRows(await file.text()))
    setFailed([])
  }

  const template = () => {
    const url = URL.createObjectURL(new Blob([`﻿${TEMPLATE}`], { type: "text/csv" }))
    const a = document.createElement("a")
    a.href = url
    a.download = "inventory-template.csv"
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Upload />
        {copy.inventory.importCsv}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={copy.inventory.importTitle}
          footer={
            <>
              <Button variant="ghost" onClick={template}>
                <Download />
                {copy.inventory.importTemplate}
              </Button>
              <Button
                disabled={rows.length === 0}
                loading={run.isPending}
                onClick={() => run.mutate()}
              >
                {copy.inventory.importRun}
              </Button>
            </>
          }
        >
          <p className="muted">{copy.inventory.importHint}</p>
          <label className="stack">
            <span className="field__label">{copy.inventory.importPick}</span>
            <input type="file" accept=".csv,text/csv" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {rows.length > 0 ? <p>{copy.inventory.importPreview(rows.length)}</p> : null}
          {failed.length > 0 ? (
            <div className="stack">
              <span className="field__label">{copy.inventory.importErrors}</span>
              <ul className="muted">
                {failed.map((f) => (
                  <li key={f.sku}>
                    <span className="mono">{f.sku}</span> — {f.error}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}
