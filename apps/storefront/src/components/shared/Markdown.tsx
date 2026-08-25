import { marked } from "marked"

/**
 * Defence-in-depth for markdown links: marked does not validate URL schemes,
 * so a compromised admin account could otherwise plant javascript:/data:
 * links in policy pages. Neutralise any non-http(s)/mailto/tel/relative href.
 */
export function sanitizeMarkdownHtml(html: string): string {
  return html.replace(/(href|src)="([^"]*)"/gi, (match, attr: string, value: string) => {
    const trimmed = value.trim().toLowerCase()
    const allowed =
      trimmed.startsWith("http://") ||
      trimmed.startsWith("https://") ||
      trimmed.startsWith("mailto:") ||
      trimmed.startsWith("tel:") ||
      trimmed.startsWith("/") ||
      trimmed.startsWith("#")
    return allowed ? match : `${attr}="#"`
  })
}

/**
 * Renders admin-authored markdown (pages, policies). Content is written by
 * the shop owner, but sanitize anyway: strip raw HTML blocks before parsing
 * and validate link schemes after.
 */
export function Markdown({ source, className }: { source: string; className?: string }) {
  const withoutRawHtml = source.replace(/<[^>]*>/g, "")
  const html = sanitizeMarkdownHtml(
    marked.parse(withoutRawHtml, { async: false, gfm: true, breaks: false }),
  )
  return (
    <div
      className={className ?? "sf-prose"}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: marked over HTML-stripped input, links scheme-checked
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
