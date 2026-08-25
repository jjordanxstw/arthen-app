/** Where media keys resolve for previews: real CDN in prod, storefront dev-media locally. */
const base =
  import.meta.env.VITE_CDN_BASE_URL ??
  `${import.meta.env.VITE_STOREFRONT_URL ?? "http://localhost:3000"}/dev-media`

export const mediaUrl = (key: string): string => `${base.replace(/\/$/, "")}/${key}`

export const STOREFRONT_URL = import.meta.env.VITE_STOREFRONT_URL ?? "http://localhost:3000"
