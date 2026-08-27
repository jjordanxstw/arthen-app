import type { ResolvedHomeSection } from "@arthen/contracts"
import Link from "next/link"
import { copy } from "@/copy"
import { getSite } from "@/lib/site"
import { NewsletterForm } from "../shared/NewsletterForm"
import { BloomGate } from "./BloomGate"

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
 * the shop link paint first and stay the LCP; the halftone garden (stage 8)
 * draws itself in behind them afterwards. Its fallback is the bare black
 * canvas the section already is — under saveData nothing else ever arrives.
 */
export async function GateSection({ content }: { content: GateContent }) {
  const site = await getSite()
  return (
    <section className="sf-gate" data-section="gate">
      <BloomGate effect={content.effect} density={content.density} />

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
