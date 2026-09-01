import type { SiteView } from "@arthen/contracts"
import { VisuallyHidden } from "@arthen/ui"
import type { ReactElement } from "react"
import { BrandFacebook, BrandInstagram, BrandLine, BrandTiktok } from "./social-icons"

const SOCIAL_LABELS: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  line: "LINE",
  facebook: "Facebook",
}

function iconFor(key: string, idPrefix: string): ReactElement | null {
  switch (key) {
    case "instagram":
      return <BrandInstagram idPrefix={idPrefix} />
    case "tiktok":
      return <BrandTiktok />
    case "line":
      return <BrandLine />
    case "facebook":
      return <BrandFacebook />
    default:
      return null
  }
}

/**
 * The one social row, shared by the footer and the gate. Known platforms get
 * their brand mark; a key the contract grows later still renders as a text
 * link until it earns an icon.
 */
export function SocialLinks({
  links,
  idPrefix,
}: {
  links: SiteView["socialLinks"]
  idPrefix: string
}) {
  return (
    <>
      {Object.entries(links).map(([key, href]) => {
        if (!href) return null
        const icon = iconFor(key, idPrefix)
        if (!icon) {
          return (
            <a key={key} href={href} target="_blank" rel="noreferrer" className="sf-text-link">
              {SOCIAL_LABELS[key] ?? key}
            </a>
          )
        }
        return (
          <a key={key} href={href} target="_blank" rel="noreferrer" className="sf-social-link">
            {icon}
            <VisuallyHidden>{SOCIAL_LABELS[key] ?? key}</VisuallyHidden>
          </a>
        )
      })}
    </>
  )
}
