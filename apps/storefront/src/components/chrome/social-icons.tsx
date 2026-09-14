/*
 * Official brand marks, drawn in their own colors — the one place the
 * storefront's no-hue rule doesn't apply, because these shapes and colors
 * belong to the platforms, not to us. They sit beside the bloom garden's
 * inks, so the color is the point. Hex lives here in SVG attributes, not in
 * CSS, keeping the token check honest.
 */

/** Instagram's gradient needs a DOM id; the prefix keeps footer + gate unique. */
export function BrandInstagram({ idPrefix }: { idPrefix: string }) {
  const gradientId = `${idPrefix}-ig-gradient`
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <radialGradient id={gradientId} cx="0.3" cy="1.1" r="1.4">
        <stop offset="0" stopColor="#FEDA75" />
        <stop offset="0.26" stopColor="#FA7E1E" />
        <stop offset="0.52" stopColor="#D62976" />
        <stop offset="0.77" stopColor="#962FBF" />
        <stop offset="1" stopColor="#4F5BD5" />
      </radialGradient>
      <rect x="1" y="1" width="22" height="22" rx="6" fill={`url(#${gradientId})`} />
      <rect
        x="5.4"
        y="5.4"
        width="13.2"
        height="13.2"
        rx="4"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.7"
      />
      <circle cx="12" cy="12" r="3.4" fill="none" stroke="#FFFFFF" strokeWidth="1.7" />
      <circle cx="16.4" cy="7.6" r="1.15" fill="#FFFFFF" />
    </svg>
  )
}

/** The note glyph, built from primitives so all three offset copies stay in sync. */
function TiktokNote({ color }: { color: string }) {
  return (
    <g>
      <rect x="12.6" y="4" width="3.1" height="11" fill={color} />
      <circle cx="9.9" cy="14.6" r="4.2" fill="none" stroke={color} strokeWidth="3.1" />
      <path d="M15.7 4.2 a5.6 5.6 0 0 0 4.9 5.3" fill="none" stroke={color} strokeWidth="3.1" />
    </g>
  )
}

export function BrandTiktok() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <g transform="translate(-0.6 -0.3)">
        <TiktokNote color="#25F4EE" />
      </g>
      <g transform="translate(0.6 0.3)">
        <TiktokNote color="#FE2C55" />
      </g>
      <TiktokNote color="#FFFFFF" />
    </svg>
  )
}

export function BrandLine() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="22" height="22" rx="5.5" fill="#06C755" />
      <path
        fill="#FFFFFF"
        d="M12 5.6c-4.14 0-7.5 2.72-7.5 6.07 0 3 2.67 5.51 6.28 5.99.25.05.58.16.66.37.08.19.05.48.03.68l-.11.64c-.03.19-.15.75.66.41.82-.34 4.43-2.6 6.04-4.45 1.12-1.22 1.44-2.46 1.44-3.64 0-3.35-3.36-6.07-7.5-6.07Z"
      />
    </svg>
  )
}

export function BrandFacebook() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="11" fill="#0866FF" />
      <path
        fill="#FFFFFF"
        d="M13.4 22.9v-8.02h2.68l.41-3.12H13.4V9.75c0-.9.25-1.52 1.55-1.52h1.65V5.44a22 22 0 0 0-2.4-.13c-2.38 0-4 1.45-4 4.12v2.33H7.5v3.12h2.7v8.02c.58.09 1.18.14 1.8.14.62 0 1.22-.05 1.8-.14Z"
      />
    </svg>
  )
}

/*
 * The gate's pair, drawn as outlines in `currentColor` so CSS can hold them at
 * --color-ink-faint and lift them to --color-ink on hover. The colored marks
 * above still carry the footer; on the menu screen the whole point is that
 * nothing outshouts the type, so the platforms give up their hues.
 */

export function MonoInstagram() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect
        x="3.2"
        y="3.2"
        width="17.6"
        height="17.6"
        rx="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="12" cy="12" r="4.1" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="16.9" cy="7.1" r="1.2" fill="currentColor" />
    </svg>
  )
}

export function MonoTiktok() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <TiktokNote color="currentColor" />
    </svg>
  )
}
