/**
 * The one piece of formatting owner-written text carries: `**bold**`.
 *
 * Deliberately not a markdown parser. The holding page is the only thing a
 * closed shop serves, so it stays free of a parser dependency; and the admin
 * needs the same reading of the same text to preview it before saving, which
 * is why this lives in core rather than in either app.
 *
 * It returns segments, never markup: every caller renders them as elements, so
 * nothing anyone types can become HTML on the page.
 */

export interface RichSegment {
  text: string
  bold: boolean
}

/** Non-greedy so `**a** and **b**` is two bold runs, not one. */
const BOLD = /\*\*([\s\S]+?)\*\*/g

/** Splits text into plain and bold runs. An unmatched `**` stays literal. */
export function parseInlineBold(source: string): RichSegment[] {
  const segments: RichSegment[] = []
  let cursor = 0
  for (const match of source.matchAll(BOLD)) {
    const start = match.index
    if (start > cursor) segments.push({ text: source.slice(cursor, start), bold: false })
    segments.push({ text: match[1] ?? "", bold: true })
    cursor = start + match[0].length
  }
  if (cursor < source.length) segments.push({ text: source.slice(cursor), bold: false })
  return segments
}

export interface BoldToggle {
  value: string
  selectionStart: number
  selectionEnd: number
}

/**
 * What the admin's **B** button does to a textarea: wrap the selection in
 * `**`, or unwrap it if it is already bold — the same key does both, the way
 * every editor behaves. The selection travels with the text so a second press
 * undoes the first.
 *
 * Pure so the behaviour is testable without a DOM; the caller restores the
 * returned selection on the element.
 */
export function toggleBold(value: string, start: number, end: number): BoldToggle {
  const selected = value.slice(start, end)
  // Nothing selected: leave the text alone rather than dropping `****` into it.
  if (selected.length === 0) return { value, selectionStart: start, selectionEnd: end }

  // The markers are inside the selection.
  if (selected.length > 4 && selected.startsWith("**") && selected.endsWith("**")) {
    const inner = selected.slice(2, -2)
    return {
      value: value.slice(0, start) + inner + value.slice(end),
      selectionStart: start,
      selectionEnd: start + inner.length,
    }
  }

  // The markers hug the selection — what you get by double-clicking a bold word.
  if (value.slice(start - 2, start) === "**" && value.slice(end, end + 2) === "**") {
    return {
      value: value.slice(0, start - 2) + selected + value.slice(end + 2),
      selectionStart: start - 2,
      selectionEnd: start - 2 + selected.length,
    }
  }

  return {
    value: `${value.slice(0, start)}**${selected}**${value.slice(end)}`,
    selectionStart: start + 2,
    selectionEnd: end + 2,
  }
}
