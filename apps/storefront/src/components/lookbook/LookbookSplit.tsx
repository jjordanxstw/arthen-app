"use client"

import type { CollectionView } from "@arthen/contracts"
import { Listbox } from "@arthen/ui"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { copy } from "@/copy"
import { formatDate } from "@/lib/format"

export interface LookbookFrame {
  key: string
  slug: string
  name: string
  image: { key: string; alt: string; width: number; height: number }
}

/** "1 Aug 2026 — Drop 01", or just the name until a date is set on it. */
function collectionLabel(collection: CollectionView): string {
  return collection.releasedAt
    ? `${formatDate(collection.releasedAt)} — ${collection.name}`
    : collection.name
}

/**
 * The lookbook as a picker rather than a scroll: one frame held large, every
 * frame in a grid beside it.
 *
 * On a wide screen the site is already a bound volume — the document does not
 * scroll, only the leaf does — so the split fills that leaf and hands its
 * overflow to the list alone. Choosing a thumbnail changes the stage and
 * nothing moves. Narrower, the volume is off: the split becomes one column,
 * the stage sits on top, and the page scrolls the ordinary way.
 */
export function LookbookSplit({
  frames,
  collections,
  activeSlug,
}: {
  frames: LookbookFrame[]
  collections: CollectionView[]
  activeSlug: string | null
}) {
  const router = useRouter()
  const [selected, setSelected] = useState(0)
  const frame = frames[selected] ?? frames[0]
  if (!frame) return null

  return (
    <div className="sf-lookbook-split" data-hook="lookbook">
      <div className="sf-lookbook-stage">
        <figure className="sf-lookbook-figure">
          <Image
            src={frame.image.key}
            alt={frame.image.alt}
            width={frame.image.width}
            height={frame.image.height}
            sizes="(min-width: 1024px) 74vw, 100vw"
            priority
            className="sf-lookbook-image"
          />
          <figcaption>
            <Link href={`/products/${frame.slug}`} className="sf-lookbook-caption">
              {frame.name}
            </Link>
          </figcaption>
        </figure>
      </div>

      <aside className="sf-lookbook-aside">
        {collections.length > 1 ? (
          <div className="sf-lookbook-switcher">
            <span className="sf-lookbook-label" id="lookbook-collection-label">
              {copy.lookbook.title}
            </span>
            <Listbox
              id="lookbook-collection"
              labelledBy="lookbook-collection-label"
              value={activeSlug ?? ""}
              options={collections.map((c) => ({ value: c.slug, label: collectionLabel(c) }))}
              onChange={(slug) => router.replace(`/lookbook?collection=${slug}`, { scroll: false })}
            />
          </div>
        ) : null}

        {/* The one scroller on the page at desktop width. */}
        <ul className="sf-lookbook-list">
          {frames.map((item, index) => (
            <li key={item.key}>
              <button
                type="button"
                className="sf-lookbook-thumb"
                aria-pressed={index === selected}
                aria-label={item.name}
                onClick={() => setSelected(index)}
              >
                <Image
                  src={item.image.key}
                  alt=""
                  width={item.image.width}
                  height={item.image.height}
                  sizes="(min-width: 1024px) 7vw, 34vw"
                  loading={index < 8 ? undefined : "lazy"}
                  className="sf-lookbook-thumb-image"
                />
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  )
}
