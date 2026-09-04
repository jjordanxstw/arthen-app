"use client"

import type { CollectionView } from "@arthen/contracts"
import { Listbox } from "@arthen/ui"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react"
import { copy } from "@/copy"
import { formatDate } from "@/lib/format"

export interface LookbookFrame {
  key: string
  slug: string
  name: string
  image: { key: string; alt: string; width: number; height: number }
}

/** How far a finger has to travel across the stage before it counts as a
 *  turn rather than as a touch that wandered. */
const SWIPE_MIN_PX = 48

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
  const listRef = useRef<HTMLUListElement>(null)
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null)

  // Turning the stage has to move the strip with it, or the frame the visitor
  // is looking at drifts out of the one place that says which frame it is.
  // Only where the strip is its own scroller, and by its own scrollTop rather
  // than scrollIntoView: moving the PAGE under someone who has just swiped
  // would take the picture they are holding with it.
  useEffect(() => {
    const list = listRef.current
    if (!list || list.scrollHeight <= list.clientHeight) return
    const item = list.children[selected] as HTMLElement | undefined
    if (!item) return
    const foot = item.offsetTop + item.offsetHeight
    if (item.offsetTop < list.scrollTop) list.scrollTo({ top: item.offsetTop })
    else if (foot > list.scrollTop + list.clientHeight) {
      list.scrollTo({ top: foot - list.clientHeight })
    }
  }, [selected])

  const turn = (step: number) =>
    setSelected((current) => (current + step + frames.length) % frames.length)

  // A phone and a tablet have no strip beside the stage to point at — it is
  // under it, and on a long roll it is off the screen entirely. So the picture
  // itself turns: swipe left for the next frame, right for the one before.
  //
  // Gated on the pointer being a finger rather than on the width. A mouse has
  // the strip within reach at every size, and dragging a picture is already
  // how you select or save one; a touchscreen laptop, meanwhile, gets the
  // gesture for the same reason a tablet does.
  const onPointerDown = (event: ReactPointerEvent) => {
    if (event.pointerType !== "touch" || frames.length < 2) return
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
  }

  const onPointerUp = (event: ReactPointerEvent) => {
    const start = swipe.current
    swipe.current = null
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    // A drag that travelled further down the page than across it was a scroll
    // that happened to begin on the picture.
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) <= Math.abs(dy)) return
    turn(dx < 0 ? 1 : -1)
  }

  const frame = frames[selected] ?? frames[0]
  if (!frame) return null

  return (
    <div className="sf-lookbook-split" data-hook="lookbook">
      {/* The gesture is an addition, never the only way through: every frame
          keeps its own button in the strip below. */}
      <div
        className="sf-lookbook-stage"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipe.current = null
        }}
      >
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
        <ul className="sf-lookbook-list" ref={listRef}>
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
