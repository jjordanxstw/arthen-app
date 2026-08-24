/** Public runtime config. NEXT_PUBLIC_* values are inlined at build time. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787"
export const SITE_URL = process.env.STOREFRONT_URL ?? "http://localhost:3000"
