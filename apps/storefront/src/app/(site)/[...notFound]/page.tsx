import { notFound } from "next/navigation"

/**
 * Catch-all for unmatched URLs. Route groups keep URLs unchanged, so this
 * routes every unknown path to the (site) not-found page — which renders
 * with the full chrome instead of Next's bare default.
 */
export default function NotFoundCatchAll(): never {
  notFound()
}
