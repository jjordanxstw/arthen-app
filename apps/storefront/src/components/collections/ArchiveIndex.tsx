"use client"

import type { CollectionView } from "@arthen/contracts"
import Link from "next/link"
import { useScramble } from "@/components/fx/useScramble"
import { copy } from "@/copy"

/**
 * The archive index: every collection as a full-width record row — mono
 * record number, oversized pixel name that scrambles under the pointer,
 * mono meta line. Deliberately imageless: the index is a list of records,
 * and the photography lives one level down inside each drawer.
 */
interface Row {
  slug: string
  name: string
  meta: string | null
  href: string
}

function RowName({ text }: { text: string }) {
  const ref = useScramble<HTMLSpanElement>(text, "hover")
  return (
    <span className="sf-archive-name" ref={ref}>
      {text}
    </span>
  )
}

export function ArchiveIndex({ items }: { items: CollectionView[] }) {
  const rows: Row[] = [
    { slug: "all", name: copy.collections.all, meta: null, href: "/collections/all" },
    ...items.map((collection) => ({
      slug: collection.slug,
      name: collection.name,
      meta: collection.description,
      href: `/collections/${collection.slug}`,
    })),
  ]

  return (
    <ol className="sf-archive-list" data-reveal-stagger>
      {rows.map((row, index) => (
        <li key={row.slug}>
          <Link href={row.href} className="sf-archive-row">
            <span className="sf-archive-index">{String(index).padStart(3, "0")}</span>
            <RowName text={row.name} />
            {row.meta ? <span className="sf-archive-meta">{row.meta}</span> : null}
          </Link>
        </li>
      ))}
    </ol>
  )
}
