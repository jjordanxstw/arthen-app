"use client"

import type { CollectionView } from "@arthen/contracts"
import dynamic from "next/dynamic"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import {
  acquireShaderSlot,
  loadShaderImage,
  releaseShaderSlot,
  ShaderBoundary,
} from "@/components/fx/DitheredImage"
import { hasSaveData, prefersReducedMotion, useIdleArmed } from "@/components/fx/motion-guards"
import { useScramble } from "@/components/fx/useScramble"
import { copy } from "@/copy"

const ImageDithering = dynamic(
  () => import("@paper-design/shaders-react").then((m) => m.ImageDithering),
  { ssr: false },
)

/**
 * The archive index: every collection as a full-width record row — mono
 * record number, oversized pixel name that scrambles under the pointer,
 * mono meta line. On hover-capable desktops a fixed preview plate shows the
 * hovered collection's hero as a permanent dither — one shader for the whole
 * page, its texture swapped per row, never remounted. Phones get an inline
 * thumbnail instead and no shader at all.
 *
 * The rows are real links and real server-rendered text; everything above is
 * decoration layered on top, and all of it obeys the shared guard chain.
 */
interface Row {
  slug: string
  name: string
  meta: string | null
  heroKey: string | null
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
    {
      slug: "all",
      name: copy.collections.all,
      meta: null,
      heroKey: null,
      href: "/collections/all",
    },
    ...items.map((collection) => ({
      slug: collection.slug,
      name: collection.name,
      meta: collection.description,
      heroKey: collection.heroKey,
      href: `/collections/${collection.slug}`,
    })),
  ]

  const armed = useIdleArmed()
  const [activeHero, setActiveHero] = useState<string | null>(null)
  const [shaderEl, setShaderEl] = useState<HTMLImageElement | null>(null)
  const slotHeld = useRef(false)

  // Claim the page's one shader slot for the preview plate — desktop pointer
  // devices only, and only when every motion guard passes.
  useEffect(() => {
    if (!armed) return
    if (prefersReducedMotion() || hasSaveData()) return
    if (!window.matchMedia("(hover: hover) and (min-width: 1024px)").matches) return
    if (acquireShaderSlot()) slotHeld.current = true
    return () => {
      if (slotHeld.current) {
        releaseShaderSlot()
        slotHeld.current = false
      }
    }
  }, [armed])

  const onPreviewLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    if (!slotHeld.current) return
    const img = event.currentTarget
    loadShaderImage(img.currentSrc || img.src)
      .then((el) => {
        if (slotHeld.current) setShaderEl(el)
      })
      .catch(() => {
        /* unreadable pixels — the plain preview image stands */
      })
  }

  return (
    <div className="sf-archive" onPointerLeave={() => setActiveHero(null)}>
      <ol className="sf-archive-list" data-reveal-stagger>
        {rows.map((row, index) => (
          <li key={row.slug}>
            <Link
              href={row.href}
              className="sf-archive-row"
              onPointerEnter={() => setActiveHero(row.heroKey)}
              onFocus={() => setActiveHero(row.heroKey)}
            >
              <span className="sf-archive-index">{String(index).padStart(3, "0")}</span>
              <RowName text={row.name} />
              {row.heroKey ? (
                <Image
                  src={row.heroKey}
                  alt=""
                  width={240}
                  height={300}
                  sizes="120px"
                  className="sf-archive-thumb"
                />
              ) : null}
              {row.meta ? <span className="sf-archive-meta">{row.meta}</span> : null}
            </Link>
          </li>
        ))}
      </ol>

      <div
        className="sf-archive-preview"
        data-active={activeHero ? "" : undefined}
        aria-hidden="true"
      >
        {activeHero ? (
          <Image
            src={activeHero}
            alt=""
            fill
            sizes="30vw"
            className="sf-archive-preview-image"
            onLoad={onPreviewLoad}
          />
        ) : null}
        {shaderEl && activeHero ? (
          <ShaderBoundary>
            <ImageDithering
              className="sf-dither-shader"
              image={shaderEl}
              fit="cover"
              type="4x4"
              size={2}
              colorSteps={3}
              originalColors
            />
          </ShaderBoundary>
        ) : null}
      </div>
    </div>
  )
}
