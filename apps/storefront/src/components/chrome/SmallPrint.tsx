import type { SiteView } from "@arthen/contracts"
import { copy } from "@/copy"
import { type GateLegalItem, LegalNav } from "./LegalNav"

/**
 * The reading matter — everything that is a policy rather than a place. It
 * sits along the bottom edge of every page because none of it is what anyone
 * came for. Shipping is missing on purpose: it has a row in the cover's menu.
 */
export const LEGAL_LINKS: readonly GateLegalItem[] = [
  { href: "/pages/returns-policy", label: copy.gate.legal.exchanges },
  { href: "/pages/pre-order-policy", label: copy.gate.legal.preorder },
  { href: "/pages/refund-policy", label: copy.gate.legal.refunds },
  { href: "/pages/cancellation-policy", label: copy.gate.legal.cancellations },
  { href: "/pages/privacy-policy", label: copy.gate.legal.privacy },
  { href: "/pages/terms-of-service", label: copy.gate.legal.terms },
]

/**
 * Two frosted plates along the bottom edge — the copyright on the left, the
 * policies on the right. This replaces the footer entirely, so it rides every
 * route rather than only the cover.
 *
 * `bleed` is for the cover, which is a full-bleed screen and wants them in the
 * true corners of the window. Everywhere else the bar is held to the same
 * width as `.sf-container`, so the two ends line up with the page's own
 * content rather than with the glass.
 */
export function SmallPrint({ site, bleed = false }: { site: SiteView; bleed?: boolean }) {
  const year = new Date().getFullYear()
  return (
    <div className="sf-smallprint" data-bleed={bleed || undefined}>
      <p className="sf-plate sf-plate--colophon">
        © {year} {site.brandName}. {copy.footer.rights}
      </p>

      {/* The dots between these are drawn in CSS, so they stay out of the tab
          order and out of every link's accessible name — LegalNav only ever
          toggles which links get one, never adds text. */}
      <LegalNav items={LEGAL_LINKS} ariaLabel={copy.footer.legalNav} />
    </div>
  )
}
