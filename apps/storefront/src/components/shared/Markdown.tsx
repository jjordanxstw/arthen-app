import { marked } from "marked"

/**
 * Renders admin-authored markdown (pages, policies). Content is written by
 * the shop owner, but sanitize anyway: strip raw HTML blocks before parsing.
 */
export function Markdown({ source, className }: { source: string; className?: string }) {
  const withoutRawHtml = source.replace(/<[^>]*>/g, "")
  const html = marked.parse(withoutRawHtml, { async: false, gfm: true, breaks: false })
  return (
    <div
      className={className ?? "sf-prose"}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: output of marked over HTML-stripped input
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
