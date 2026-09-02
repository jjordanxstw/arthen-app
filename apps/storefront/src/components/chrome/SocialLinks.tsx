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
 * The @handle as the profile URL spells it. LINE writes its own @ into the
 * path, so one is only added where there is not already one.
 */
function handleFor(href: string): string | null {
  try {
    const last = new URL(href).pathname.split("/").filter(Boolean).at(-1)
    if (!last) return null
    return last.startsWith("@") ? last : `@${last}`
  } catch {
    return null
  }
}

/**
 * The one social row, shared by the footer and the gate. Known platforms get
 * their brand mark; a key the contract grows later still renders as a text
 * link until it earns an icon.
 *
 * `withHandles` is for the menu panel, where there is room to say the name:
 * the mark keeps its meaning and the @handle beside it becomes the visible
 * label instead of a hidden one. A URL with nothing to read a handle out of
 * falls back to the icon-only row.
 */
export function SocialLinks({
  links,
  idPrefix,
  withHandles = false,
}: {
  links: SiteView["socialLinks"]
  idPrefix: string
  withHandles?: boolean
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
        const handle = withHandles ? handleFor(href) : null
        return (
          <a key={key} href={href} target="_blank" rel="noreferrer" className="sf-social-link">
            {icon}
            {handle ? (
              <span>
                <VisuallyHidden>{`${SOCIAL_LABELS[key] ?? key} `}</VisuallyHidden>
                {handle}
              </span>
            ) : (
              <VisuallyHidden>{SOCIAL_LABELS[key] ?? key}</VisuallyHidden>
            )}
          </a>
        )
      })}
    </>
  )
}
