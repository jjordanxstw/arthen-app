"use client"

import { Dialog } from "@arthen/ui"
import Link from "next/link"
import { copy } from "@/copy"
import type { DirectoryWing } from "@/lib/directory"

/**
 * The wall directory. One menu for every viewport — the building's whole
 * floor plan at once, rather than a phone-sized list of the same four links.
 * Galleries are numbered like rooms; the service wings are not, because a
 * museum numbers what you come to see and names what you need.
 */
export function SiteDirectory({
  wings,
  institution,
  open,
  onClose,
}: {
  wings: DirectoryWing[]
  institution: string
  open: boolean
  onClose: () => void
}) {
  return (
    <Dialog open={open} onClose={onClose} title={copy.museum.directory} className="sf-directory">
      <p className="sf-directory-intro">{copy.museum.directoryIntro}</p>

      <div className="sf-directory-plan">
        {wings.map((wing) => (
          <nav className="sf-wing" key={wing.key} data-wing={wing.key} aria-label={wing.title}>
            <h3 className="sf-wing-title">{wing.title}</h3>
            <ul className="sf-wing-list">
              {wing.entries.map((entry, index) => (
                <li key={entry.href}>
                  <Link href={entry.href} className="sf-wing-entry" onClick={onClose}>
                    {wing.numbered ? (
                      <span className="sf-wing-number" aria-hidden="true">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    ) : null}
                    <span className="sf-wing-label">{entry.label}</span>
                    {entry.note ? <span className="sf-wing-note">{entry.note}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <p className="sf-directory-plate">{institution}</p>
    </Dialog>
  )
}
