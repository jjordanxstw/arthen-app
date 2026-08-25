import type { ResolvedHomeSection } from "@arthen/contracts"
import Link from "next/link"
import { copy } from "@/copy"
import { getSite } from "@/lib/site"
import { NewsletterForm } from "../shared/NewsletterForm"
import { ClothGate } from "./ClothGate"
import { clothConfig } from "./cloth/config"

type GateContent = Extract<ResolvedHomeSection, { type: "gate" }>["content"]

/** Known nav items map to real routes; anything else falls back to /pages/<item>. */
const NAV_ROUTES: Record<string, string> = {
  shop: "/collections/all",
  lookbook: "/lookbook",
  archive: "/collections",
  about: "/pages/about",
  contact: "/pages/contact",
}

const SOCIAL_LABELS: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  line: "LINE",
  facebook: "Facebook",
}

/**
 * Full-viewport intro panel (spec stage 3.2). Server-rendered so the logo and
 * the shop link paint first and stay the LCP; the cloth canvas (stage 8)
 * mounts later behind it. The inline SVG thread grid doubles as the
 * reduced-motion / saveData / low-power fallback for the cloth effect.
 */
export async function GateSection({ content }: { content: GateContent }) {
  const site = await getSite()
  return (
    <section className="sf-gate" data-section="gate">
      <svg className="sf-gate-grid" aria-hidden="true" focusable="false">
        <defs>
          <pattern id="sf-gate-threads" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M28 0H0v28" fill="none" stroke="currentColor" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#sf-gate-threads)" />
        {/* Same motif the cloth stitches, dashed to read as thread. */}
        <svg
          className="sf-gate-motif"
          aria-hidden="true"
          focusable="false"
          x={`${(clothConfig.motif.center[0] - clothConfig.motif.scale / 2) * 100}%`}
          y={`${(clothConfig.motif.center[1] - clothConfig.motif.scale / 2) * 100}%`}
          width={`${clothConfig.motif.scale * 100}%`}
          height={`${clothConfig.motif.scale * 100}%`}
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid meet"
        >
          {clothConfig.motif.paths.map((d) => (
            <path
              key={d}
              d={d}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeDasharray="2.5 3"
              strokeLinecap="round"
            />
          ))}
        </svg>
      </svg>

      <ClothGate effect={content.effect} density={content.clothDensity} />

      <div className="sf-gate-panel">
        <p className="sf-gate-logo">{site.brandName}</p>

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

        {content.showSubscribe ? <NewsletterForm source="gate" /> : null}

        <div className="sf-gate-social">
          {Object.entries(site.socialLinks).map(([key, href]) =>
            href ? (
              <a key={key} href={href} target="_blank" rel="noreferrer" className="sf-text-link">
                {SOCIAL_LABELS[key] ?? key}
              </a>
            ) : null,
          )}
        </div>
      </div>
    </section>
  )
}
