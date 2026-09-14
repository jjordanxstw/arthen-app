import type { ResolvedHomeSection } from "@arthen/contracts"
import { VisuallyHidden } from "@arthen/ui"
import Image from "next/image"
import Link from "next/link"
import type { ReactElement } from "react"
import { MonoInstagram, MonoTiktok } from "@/components/chrome/social-icons"
import { copy } from "@/copy"
import { getSite } from "@/lib/site"
import { NewsletterForm } from "../shared/NewsletterForm"
import { BloomGate } from "./BloomGate"
import { DEFAULT_GATE_EFFECT } from "./effects"

type GateContent = Extract<ResolvedHomeSection, { type: "gate" }>["content"]

/**
 * Known nav items map to real routes; anything else falls back to
 * /pages/<item>. Two-word items have to be listed here — the fallback
 * percent-encodes the space, and /pages/retail%20stores is not a page.
 */
const NAV_ROUTES: Record<string, string> = {
  shop: "/collections/all",
  lookbook: "/lookbook",
  shipping: "/pages/shipping-policy",
  about: "/pages/about",
  contact: "/pages/contact",
  "retail stores": "/pages/retail-stores",
  "the story": "/pages/the-story",
}

/**
 * The two platforms the menu screen carries, in the order they are drawn. The
 * footer still shows the full set in full color — the gate is deliberately
 * quieter than the rest of the site.
 */
const GATE_SOCIAL: readonly { key: "instagram" | "tiktok"; label: string; icon: ReactElement }[] = [
  { key: "instagram", label: "Instagram", icon: <MonoInstagram /> },
  { key: "tiktok", label: "TikTok", icon: <MonoTiktok /> },
]

/**
 * The cover: one screen, no scroll, everything on the left.
 *
 * The mark stands above a single hairline box divided into three rooms — the
 * menu, the subscribe field, the two social marks. The small print in the
 * bottom corners is the layout's, shared with every other route. The rest of
 * the frame belongs to the backdrop: the pixel-rendered figure the gate canvas
 * draws once it has armed (`effects/backdrop.ts`).
 *
 * Server-rendered so the menu paints first and stays the LCP; the canvas arms
 * itself afterwards, and under saveData never arrives at all.
 *
 * `data-gate-room` names the room that will arm, so the stylesheet can dress
 * the panel for it from the first paint — the temple holds the menu inside a
 * doorway it draws, and wants no second frame around it. With the effect off
 * there is no room, and the panel keeps its own box.
 */
export async function GateSection({ content }: { content: GateContent }) {
  const site = await getSite()
  return (
    <section
      className="sf-gate"
      data-section="gate"
      data-gate-room={content.effect === "bloom" ? DEFAULT_GATE_EFFECT : undefined}
    >
      <BloomGate effect={content.effect} density={content.density} />

      <div className="sf-gate-panel">
        {/* unoptimized on purpose: the project loader treats every src as an
            R2 object key for product photography, and this is a fixed static
            asset that ships with the app. */}
        <Image
          src="/logos/arthen-mark.png"
          alt={site.brandName}
          width={842}
          height={209}
          unoptimized
          priority
          className="sf-gate-logo"
        />

        <div className="sf-gate-box">
          <nav className="sf-gate-nav" aria-label={copy.a11y.gateNav}>
            {content.navItems.map((item) => (
              <Link
                key={item}
                href={NAV_ROUTES[item] ?? `/pages/${encodeURIComponent(item)}`}
                className="sf-gate-nav-link"
              >
                {item}
              </Link>
            ))}
          </nav>

          {content.showSubscribe ? (
            <div className="sf-gate-sub">
              <NewsletterForm source="gate" />
            </div>
          ) : null}

          <div className="sf-gate-social">
            {GATE_SOCIAL.map(({ key, label, icon }) => {
              const href = site.socialLinks[key]
              if (!href) return null
              return (
                <a
                  key={key}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="sf-gate-social-link"
                >
                  {icon}
                  <VisuallyHidden>{label}</VisuallyHidden>
                </a>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
