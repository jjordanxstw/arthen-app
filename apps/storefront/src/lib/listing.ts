import type { ListingView } from "@arthen/contracts"

/**
 * The shop's view dropdown. The owner writes the labels in Settings, so the
 * URL cannot key off an index (reordering would change what a link means) nor
 * off the raw label (spaces and case do not belong in a query string). Each
 * view gets a slug derived from its label, deduped in order.
 */
export interface ResolvedListingView extends ListingView {
  slug: string
}

export function listingViews(views: ListingView[]): ResolvedListingView[] {
  const seen = new Set<string>()
  return views.map((view, index) => {
    const base =
      view.label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || `view-${index + 1}`
    let slug = base
    for (let n = 2; seen.has(slug); n += 1) slug = `${base}-${n}`
    seen.add(slug)
    return { ...view, slug }
  })
}

/** The first view is the default — an unknown slug falls back to it. */
export function currentListingView(
  views: ResolvedListingView[],
  slug: string | undefined,
): ResolvedListingView | undefined {
  return views.find((view) => view.slug === slug) ?? views[0]
}
