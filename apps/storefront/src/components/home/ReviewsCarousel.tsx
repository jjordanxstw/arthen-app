"use client"

import type { ReviewView } from "@arthen/contracts"
import { IconStar } from "@arthen/ui"
import { useEffect, useRef, useState } from "react"
import { copy } from "@/copy"
import { formatDate } from "@/lib/format"
import { prefersReducedMotion } from "../fx/motion-guards"

/** Clones appended after the real slides so the wrap never shows a gap. */
const PER_VIEW = 4
const ADVANCE_MS = 5000

export function Stars({ rating }: { rating: number }) {
  return (
    <span className="sf-stars" role="img" aria-label={copy.a11y.rating(rating)}>
      {[1, 2, 3, 4, 5].map((step) => (
        <IconStar key={step} size={14} filled={step <= Math.round(rating)} />
      ))}
    </span>
  )
}

function ReviewCard({ review, clone = false }: { review: ReviewView; clone?: boolean }) {
  return (
    <li className="sf-review" aria-hidden={clone || undefined} data-clone={clone ? "" : undefined}>
      <Stars rating={review.rating} />
      {review.title ? <p className="sf-review-title">{review.title}</p> : null}
      <p className="sf-review-body">{review.body}</p>
      <p className="sf-review-meta">
        {review.authorName} · {formatDate(review.reviewedAt)}
      </p>
    </li>
  )
}

/**
 * Desktop: a 4-across track that slides one card every five seconds and wraps
 * seamlessly through cloned head slides. Mobile keeps the native snap-scroll
 * row — autoplay never fights a finger. Pauses on hover, focus, hidden tab,
 * off-screen, and under prefers-reduced-motion the track never moves at all
 * (the viewport stays scrollable instead).
 */
export function ReviewsCarousel({ reviews }: { reviews: ReviewView[] }) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLUListElement>(null)
  const [index, setIndex] = useState(0)
  const [stride, setStride] = useState(0)
  const [instant, setInstant] = useState(false)
  const indexRef = useRef(0)
  const pausedRef = useRef({ hover: false, focus: false, offscreen: true })
  indexRef.current = index

  // Below a full row a clone would stand beside its original mid-wrap, so
  // anything under 4-across renders as the static row and skips the timer.
  const autoplay = reviews.length >= PER_VIEW

  useEffect(() => {
    const track = trackRef.current
    if (!track) return
    const measure = () => {
      const slides = track.children
      if (slides.length > 1) {
        const a = slides[0] as HTMLElement
        const b = slides[1] as HTMLElement
        setStride(b.offsetLeft - a.offsetLeft)
      }
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(track)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport || !autoplay) return
    const io = new IntersectionObserver(([entry]) => {
      pausedRef.current.offscreen = !entry?.isIntersecting
    })
    io.observe(viewport)
    return () => io.disconnect()
  }, [autoplay])

  useEffect(() => {
    if (!autoplay) return
    const desktop = window.matchMedia("(min-width: 768px)")
    const onBreakpoint = () => {
      // Dropping to mobile hands control to native scroll; reset the track.
      if (!desktop.matches) {
        setInstant(true)
        setIndex(0)
      }
    }
    desktop.addEventListener("change", onBreakpoint)
    const timer = window.setInterval(() => {
      if (!desktop.matches || prefersReducedMotion()) return
      if (document.visibilityState !== "visible") return
      const paused = pausedRef.current
      if (paused.hover || paused.focus || paused.offscreen) return
      const current = indexRef.current
      if (current >= reviews.length) {
        // Fallback: a hidden-tab transition can swallow its transitionend.
        setInstant(true)
        setIndex(0)
      } else {
        setIndex(current + 1)
      }
    }, ADVANCE_MS)
    return () => {
      desktop.removeEventListener("change", onBreakpoint)
      window.clearInterval(timer)
    }
  }, [autoplay, reviews.length])

  // The seamless wrap: once the clones have slid into view, snap back to the
  // identical real slides with the transition suppressed for one paint.
  useEffect(() => {
    const track = trackRef.current
    if (!track || !autoplay) return
    const onEnd = (event: TransitionEvent) => {
      if (event.target !== track || event.propertyName !== "transform") return
      if (indexRef.current >= reviews.length) {
        setInstant(true)
        setIndex(0)
      }
    }
    track.addEventListener("transitionend", onEnd)
    return () => track.removeEventListener("transitionend", onEnd)
  }, [autoplay, reviews.length])

  useEffect(() => {
    if (!instant) return
    // Two frames: one to paint the suppressed snap, one before re-arming.
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setInstant(false))
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [instant])

  return (
    <div
      className="sf-reviews-viewport"
      ref={viewportRef}
      onPointerEnter={() => {
        pausedRef.current.hover = true
      }}
      onPointerLeave={() => {
        pausedRef.current.hover = false
      }}
      onFocusCapture={() => {
        pausedRef.current.focus = true
      }}
      onBlurCapture={() => {
        pausedRef.current.focus = false
      }}
    >
      <ul
        className="sf-reviews-track"
        ref={trackRef}
        data-instant={instant ? "" : undefined}
        style={stride > 0 ? { transform: `translate3d(${-index * stride}px, 0, 0)` } : undefined}
      >
        {reviews.map((review) => (
          <ReviewCard key={review.id} review={review} />
        ))}
        {autoplay
          ? reviews
              .slice(0, PER_VIEW)
              .map((review) => <ReviewCard key={`clone-${review.id}`} review={review} clone />)
          : null}
      </ul>
    </div>
  )
}
