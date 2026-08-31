import type { SiteView } from "@arthen/contracts"
import Image from "next/image"
import Link from "next/link"
import { copy } from "@/copy"
import { headerRooms } from "@/lib/rooms"
import { NewsletterForm } from "../shared/NewsletterForm"
import { Folio } from "./Folio"

const SOCIAL_LABELS: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  line: "LINE",
  facebook: "Facebook",
}

export function Footer({ site }: { site: SiteView }) {
  const year = new Date().getFullYear()
  return (
    <footer className="sf-footer" data-hook="footer">
      <div className="sf-container sf-footer-grid">
        <div className="sf-footer-brand">
          <p className="sf-footer-logo">{site.brandName}</p>
          {site.tagline ? <p className="sf-footer-tagline">{site.tagline}</p> : null}
          <div className="sf-footer-social">
            {Object.entries(site.socialLinks).map(([key, href]) =>
              href ? (
                <a key={key} href={href} target="_blank" rel="noreferrer" className="sf-text-link">
                  {SOCIAL_LABELS[key] ?? key}
                </a>
              ) : null,
            )}
          </div>
        </div>

        <nav className="sf-footer-column" aria-label={copy.footer.shopColumn}>
          <h2 className="sf-footer-heading">{copy.footer.shopColumn}</h2>
          <Link href="/collections/all">{copy.collections.all}</Link>
          <Link href="/collections">{copy.collections.indexTitle}</Link>
          <Link href="/lookbook">{copy.nav.lookbook}</Link>
          <Link href="/waitlist">{copy.waitlist.title}</Link>
        </nav>

        <nav className="sf-footer-column" aria-label={copy.footer.helpColumn}>
          <h2 className="sf-footer-heading">{copy.footer.helpColumn}</h2>
          <Link href="/order">{copy.footer.orderTracking}</Link>
          <Link href="/pages/shipping-policy">{copy.footer.shippingPolicy}</Link>
          <Link href="/pages/returns-policy">{copy.footer.returnsPolicy}</Link>
          <Link href="/pages/pre-order-policy">{copy.footer.preorderPolicy}</Link>
        </nav>

        <nav className="sf-footer-column" aria-label={copy.footer.aboutColumn}>
          <h2 className="sf-footer-heading">{copy.footer.aboutColumn}</h2>
          <Link href="/pages/about">{copy.footer.about}</Link>
          <Link href="/pages/privacy-policy">{copy.footer.privacy}</Link>
          <Link href="/pages/terms-of-service">{copy.footer.terms}</Link>
        </nav>

        <div className="sf-footer-column sf-footer-newsletter">
          <h2 className="sf-footer-heading">{copy.footer.newsletterTitle}</h2>
          <NewsletterForm source="footer" />
          <address className="sf-footer-contact">
            {site.contact.email ? (
              <a href={`mailto:${site.contact.email}`}>{site.contact.email}</a>
            ) : null}
            {site.contact.phone ? <span>{site.contact.phone}</span> : null}
            {site.contact.address ? <span>{site.contact.address}</span> : null}
          </address>
        </div>
      </div>

      <div className="sf-container sf-footer-wordmark" aria-hidden="true">
        {site.brandName}
      </div>

      {/* Inside the volume this row is all that is left of the footer — the
          running foot of a book: imprint, folio, the fine print, badge. The
          policy links only appear there, because that is the only place the
          columns above are not on screen. */}
      <div className="sf-container sf-footer-bottom">
        <p>
          © {year} {site.brandName}. {copy.footer.rights}
        </p>
        <Folio rooms={headerRooms(site.nav)} />
        <nav className="sf-colophon-links" aria-label={copy.footer.helpColumn}>
          <Link href="/pages/shipping-policy">{copy.footer.shippingPolicy}</Link>
          <Link href="/pages/returns-policy">{copy.footer.returnsPolicy}</Link>
          <Link href="/pages/privacy-policy">{copy.footer.privacy}</Link>
          <Link href="/pages/terms-of-service">{copy.footer.terms}</Link>
        </nav>
        {site.dbdBadge ? (
          <a
            href={site.dbdBadge.href}
            target="_blank"
            rel="noreferrer"
            className="sf-footer-dbd"
            data-hook="dbd-badge"
          >
            <Image src={site.dbdBadge.imageKey} alt={copy.footer.dbdAlt} width={100} height={38} />
          </a>
        ) : null}
      </div>
    </footer>
  )
}
