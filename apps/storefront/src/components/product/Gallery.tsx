"use client"

import type { ProductImageView } from "@arthen/contracts"
import Image from "next/image"
import { useRef, useState } from "react"
import { DitheredImage } from "@/components/fx/DitheredImage"

/**
 * Mobile: swipeable scroll-snap row with dot indicators.
 * Desktop: app.css turns the same track into a vertical stack, so every image
 * is reachable by scrolling while the buy box stays sticky beside it.
 */
export function Gallery({ images }: { images: ProductImageView[] }) {
  const [active, setActive] = useState(0)
  const trackRef = useRef<HTMLDivElement>(null)

  if (images.length === 0) {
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
      <div className="sf-gallery-track" ref={trackRef} onScroll={onTrackScroll}>
        {images.map((image, index) => (
          <div className="sf-gallery-slide" key={image.key}>
            {index === 0 ? (
              // The hero specimen resolves out of dither — the page's one
              // shader. The real image underneath is still the priority LCP.
              <DitheredImage
                treatment="reveal"
                src={image.key}
                alt={image.alt}
                width={image.width}
                height={image.height}
                sizes="(max-width: 1023px) 100vw, 50vw"
                priority
              />
            ) : (
              <Image
                src={image.key}
                alt={image.alt}
                width={image.width}
                height={image.height}
                sizes="(max-width: 1023px) 100vw, 50vw"
                loading="lazy"
              />
            )}
          </div>
        ))}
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
    </div>
  )
}
