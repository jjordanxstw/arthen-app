import type { ReactNode, SVGProps } from "react"

interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number
}

const Svg = ({ size = 20, children, ...rest }: IconProps & { children: ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth="1"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
    {...rest}
  >
    {children}
  </svg>
)

export const IconCart = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 7h14l-1.2 11a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 7Z" />
    <path d="M8.5 9.5V6a3.5 3.5 0 0 1 7 0v3.5" />
  </Svg>
)

export const IconSearch = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-3.8-3.8" />
  </Svg>
)

/** Two sliders, the shop bar's filter affordance. */
export const IconFilter = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 8h11M19 8h1M4 16h5M13 16h7" />
    <circle cx="17" cy="8" r="2" />
    <circle cx="11" cy="16" r="2" />
  </Svg>
)

export const IconMenu = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Svg>
)

export const IconClose = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
)

export const IconChevronDown = (p: IconProps) => (
  <Svg {...p}>
    <path d="m6 9 6 6 6-6" />
  </Svg>
)

export const IconChevronLeft = (p: IconProps) => (
  <Svg {...p}>
    <path d="m15 6-6 6 6 6" />
  </Svg>
)

export const IconChevronRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="m9 6 6 6-6 6" />
  </Svg>
)

export const IconArrowRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 12h16m0 0-6-6m6 6-6 6" />
  </Svg>
)

export const IconPlus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)

export const IconMinus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12h14" />
  </Svg>
)

/* The caption bar's minimise: the rule sits on the FLOOR of the cell, which is
   what makes it read as a window control rather than as IconMinus's subtract. */
export const IconMinimise = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 17h12" />
  </Svg>
)

export const IconCheck = (p: IconProps) => (
  <Svg {...p}>
    <path d="m5 13 4.5 4.5L19 7" />
  </Svg>
)

export const IconStar = ({ filled = false, ...p }: IconProps & { filled?: boolean }) => (
  <Svg {...p} fill={filled ? "currentColor" : "none"}>
    <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8L12 3.5Z" />
  </Svg>
)

export const IconTrash = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 12a2 2 0 0 1-2 1.9H9a2 2 0 0 1-2-1.9L6 7" />
    <path d="M10 11v6M14 11v6" />
  </Svg>
)

export const IconGrip = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01" strokeWidth="3" />
  </Svg>
)

export const IconUpload = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 16V4m0 0L7 9m5-5 5 5" />
    <path d="M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" />
  </Svg>
)

export const IconExternal = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 5h5v5M19 5l-8 8" />
    <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
  </Svg>
)

export const IconCopy = (p: IconProps) => (
  <Svg {...p}>
    <rect x="9" y="9" width="11" height="11" rx="1" />
    <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
  </Svg>
)

export const IconEdit = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
    <path d="m13.5 6.5 3 3" />
  </Svg>
)

export const IconEye = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
)

export const IconImage = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" rx="1" />
    <circle cx="9" cy="10" r="2" />
    <path d="m3 18 6-5 4 3 4-3 4 3" />
  </Svg>
)

export const IconLogout = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M4 12h11m0 0-4-4m4 4-4 4" />
  </Svg>
)

export const IconWarning = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4 2.5 20h19L12 4Z" />
    <path d="M12 10v4.5M12 17.5v.01" />
  </Svg>
)

export const IconZoomIn = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-3.8-3.8M11 8.5v5M8.5 11h5" />
  </Svg>
)

// ── Window controls, drawn in pixels ────────────────────────────────
/**
 * The caption bar's own trio, drawn on a grid instead of with the pen the rest
 * of this file uses: 8×8 cells, filled, snapped to the device grid, so at a
 * 16px icon every cell is exactly two pixels and no edge is ever softened.
 * Chunky on purpose — this is the one place the chrome quotes an old desktop
 * window, and a hairline glyph there would read as a different family.
 */
const Pixels = ({ size = 16, children, ...rest }: IconProps & { children: ReactNode }) => (
  <svg
    viewBox="0 0 8 8"
    width={size}
    height={size}
    fill="currentColor"
    shapeRendering="crispEdges"
    aria-hidden="true"
    focusable="false"
    {...rest}
  >
    {children}
  </svg>
)

/** The one hue these three carry — the gate's blood, taken up to a signal red
    so it holds on a white caption bar. One or two cells each, never more: the
    colour is a mark on the drawing, not the drawing. */
const SIGNAL = "var(--color-signal)"

/** A moon going down behind the sill: the window rolled up to its own name.
    The speck in the hollow is the one lit thing left when the room is dark. */
export const IconWindowFold = (p: IconProps) => (
  <Pixels {...p}>
    <path d="M2 1h3v1H2zM1 2h2v4H1zM2 6h3v1H2z" />
    <path fill={SIGNAL} d="M5 2h1v1H5z" />
  </Pixels>
)

/** The same moon full again — the window unrolled. */
export const IconWindowUnfold = (p: IconProps) => (
  <Pixels {...p}>
    <path d="M2 1h4v1H2zM1 2h6v4H1zM2 6h4v1H2z" />
    <path fill={SIGNAL} d="M6 1h1v1H6z" />
  </Pixels>
)

/** A doorway with blood on its threshold — the temple's own way through, and
    the control that opens the whole floor plan. */
export const IconWindowDoor = (p: IconProps) => (
  <Pixels {...p}>
    <path d="M3 0h2v1H3zM2 1h4v1H2zM1 2h2v1H1zM5 2h2v1H5zM1 3h1v4H1zM6 3h1v4H6z" />
    <path fill={SIGNAL} d="M1 7h6v1H1z" />
  </Pixels>
)

/** A cross stepped cell by cell, two cells wide where the arms meet — and the
    only glyph drawn wholly in the signal: it is the one that leaves. */
export const IconWindowClose = (p: IconProps) => (
  <Pixels {...p}>
    <path
      fill={SIGNAL}
      d="M1 1h1v1H1zM6 1h1v1H6zM2 2h1v1H2zM5 2h1v1H5zM3 3h2v2H3zM2 5h1v1H2zM5 5h1v1H5zM1 6h1v1H1zM6 6h1v1H6z"
    />
  </Pixels>
)

// ── Feature-row icons (contracts FEATURE_ICONS) ─────────────────────

export const IconShipping = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2.5 6h11v11h-11zM13.5 10h4l3 3v4h-7" />
    <circle cx="6.5" cy="17.5" r="1.8" />
    <circle cx="17" cy="17.5" r="1.8" />
  </Svg>
)

export const IconQuality = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3 4 7v5c0 4.6 3.2 7.9 8 9 4.8-1.1 8-4.4 8-9V7l-8-4Z" />
    <path d="m8.5 12 2.5 2.5 4.5-5" />
  </Svg>
)

export const IconReturns = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 9a8 8 0 0 1 14.5-2.5M20 15a8 8 0 0 1-14.5 2.5" />
    <path d="M18.5 2.5v4h-4M5.5 21.5v-4h4" />
  </Svg>
)

export const IconSecure = (p: IconProps) => (
  <Svg {...p}>
    <rect x="5" y="10" width="14" height="10" rx="1" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2.5" />
  </Svg>
)

export const IconChat = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 5h16v11H9l-5 4V5Z" />
    <path d="M8 9.5h8M8 12.5h5" />
  </Svg>
)

const featureIcons = {
  shipping: IconShipping,
  quality: IconQuality,
  returns: IconReturns,
  secure: IconSecure,
  chat: IconChat,
  star: IconStar,
} as const

export type FeatureIconName = keyof typeof featureIcons

/** Renders the icon named in a feature_row section's content. */
export function FeatureIcon({ name, ...props }: IconProps & { name: FeatureIconName }) {
  const Component = featureIcons[name] ?? IconStar
  return <Component {...props} />
}
