"use client"

import type { ProductImageView } from "@arthen/contracts"
import { Dialog, IconZoomIn } from "@arthen/ui"
import Image from "next/image"
import { useRef, useState } from "react"
import { copy } from "@/copy"

/**
 * Main image + thumbnail strip; on mobile the strip becomes a swipeable
 * scroll-snap row with dot indicators; click opens a zoom dialog.
 */
export function Gallery({
  images,
  productName,
}: {
  images: ProductImageView[]
  productName: string
}) {
  const [active, setActive] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)
  const trackRef = useRef<HTMLDivElement>(null)
  const current = images[active]

  if (images.length === 0 || !current) {
    return <div className="sf-gallery sf-gallery--empty" aria-hidden="true" />
  }

  const onTrackScroll = () => {
    const track = trackRef.current
    if (!track) return
    const index = Math.round(track.scrollLeft / track.clientWidth)
    if (index !== active && index >= 0 && index < images.length) setActive(index)
  }

  return (
    <div className="sf-gallery" data-hook="gallery">
      {/* Mobile: swipeable track with dots */}
      <div
        className="sf-gallery-track"
        ref={trackRef}
        onScroll={onTrackScroll}
        aria-label={productName}
      >
        {images.map((image, index) => (
          <button
            key={image.key}
            type="button"
            className="sf-gallery-slide"
            onClick={() => setZoomOpen(true)}
            aria-label={`${copy.product.zoom} — ${copy.product.galleryImageOf(index + 1, images.length)}`}
          >
            <Image
              src={image.key}
              alt={image.alt}
              width={image.width}
              height={image.height}
              sizes="(max-width: 1023px) 100vw, 50vw"
              priority={index === 0}
              loading={index === 0 ? undefined : "lazy"}
            />
          </button>
        ))}
        <span className="sf-gallery-zoom-hint" aria-hidden="true">
          <IconZoomIn size={16} />
        </span>
      </div>

      <div className="sf-gallery-dots" aria-hidden="true">
        {images.map((image, index) => (
          <span
            key={image.key}
            className="sf-gallery-dot"
            data-active={index === active || undefined}
          />
        ))}
      </div>

      {/* Desktop: thumbnail strip */}
      <div className="sf-gallery-thumbs" role="tablist" aria-label={productName}>
        {images.map((image, index) => (
          <button
            key={image.key}
            type="button"
            role="tab"
            aria-selected={index === active}
            aria-label={copy.product.galleryImageOf(index + 1, images.length)}
            className="sf-gallery-thumb"
            data-active={index === active || undefined}
            onClick={() => {
              setActive(index)
              trackRef.current?.scrollTo({ left: index * trackRef.current.clientWidth })
            }}
          >
            <Image src={image.key} alt="" width={96} height={120} sizes="96px" loading="lazy" />
          </button>
        ))}
      </div>

      <Dialog
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={current.alt}
        hideTitle
        className="sf-zoom-dialog"
      >
        <Image
          src={current.key}
          alt={current.alt}
          width={current.width}
          height={current.height}
          sizes="92vw"
          className="sf-zoom-image"
        />
      </Dialog>
    </div>
  )
}
