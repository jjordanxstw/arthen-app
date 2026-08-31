import type { ReactNode } from "react"

/**
 * The caption beside the work: title, a sentence about what you are looking
 * at, then the facts on one rule — so arriving anywhere in the building
 * feels like arriving somewhere, not like a page swap.
 *
 * The heading level is the caller's: a gallery's label carries the page h1,
 * a label used inside a page does not.
 */
export function WallLabel({
  title,
  note,
  facts = [],
  as: Heading = "h1",
}: {
  title: ReactNode
  note?: string | null
  facts?: string[]
  as?: "h1" | "h2"
}) {
  return (
    <header className="sf-wall" data-hook="wall-label">
      <Heading className="sf-wall-title">{title}</Heading>
      {note ? <p className="sf-wall-note">{note}</p> : null}
      {facts.length > 0 ? (
        <ul className="sf-wall-facts">
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      ) : null}
    </header>
  )
}
