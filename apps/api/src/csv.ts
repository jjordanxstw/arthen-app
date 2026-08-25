/**
 * CSV with a UTF-8 BOM so Excel opens Thai text and ฿ correctly.
 * Customer-supplied cells are defused against spreadsheet formula injection:
 * a leading = + - @ or tab would otherwise execute when the admin opens the
 * export in Excel, so those cells get a leading apostrophe.
 */
export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const escapeCell = (value: string | number | null | undefined): string => {
    if (value === null || value === undefined) return ""
    let s = String(value)
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [headers, ...rows].map((row) => row.map(escapeCell).join(","))
  return `﻿${lines.join("\r\n")}\r\n`
}

export function csvResponse(filename: string, content: string): Response {
  return new Response(content, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  })
}
