"use client"

import type { CollectionView } from "@arthen/contracts"
import { IconFilter, IconSearch, Listbox } from "@arthen/ui"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { Panel } from "@/components/chrome/Panel"
import { copy } from "@/copy"
import type { ResolvedListingView } from "@/lib/listing"

const SIZES = ["S", "M", "L", "XL", "XXL"]
const SEARCH_DEBOUNCE_MS = 350

const shopHref = (slug: string, next: URLSearchParams) =>
  `/collections/${slug}${next.size > 0 ? `?${next}` : ""}`

const withParam = (next: URLSearchParams, key: string, value: string) => {
  if (value) next.set(key, value)
  else next.delete(key)
}

interface Draft {
  collection: string
  availability: string
  size: string
  sort: string
}

const FILTER_PANEL_ID = "shop-filter-panel"

/**
 * A second band of chrome under the masthead: the search field at the start,
 * the owner's view dropdown and the filter button at the end. Everything else
 * — collection, availability, size, sort — lives behind that button, so the
 * shop opens on product rather than on chrome.
 *
 * The band sticks, and the filter opens *inside* it as a panel rather than as
 * a drawer over the page: the rule under the bar becomes the rule over the
 * panel, so the two read as one piece of chrome carrying on downward, the
 * wordmark is never covered, and the sheet is simply pushed down.
 *
 * The collection is the route (/collections/<slug> already scopes the query),
 * so picking one navigates; the rest are searchParams. The dropdowns are the
 * hand-rolled Listbox primitive, not native selects, so the popup obeys the
 * design system on every platform.
 */
export function ShopBar({
  views,
  collections = [],
  activeSlug = "all",
}: {
  views: ResolvedListingView[]
  collections?: CollectionView[]
  activeSlug?: string
}) {
  const router = useRouter()
  const params = useSearchParams()

  const queryParam = params.get("q") ?? ""
  const [term, setTerm] = useState(queryParam)
  // What we last pushed to the URL ourselves. Without it the echo of our own
  // replace would reset the field to a value the visitor has already typed past.
  const pushed = useRef(queryParam)

  const search = params.toString()

  // Typing rewrites ?q= after a pause rather than on every keystroke — the
  // grid is a server render, and one request per character would thrash it.
  useEffect(() => {
    if (term === queryParam) return
    const timer = setTimeout(() => {
      const next = new URLSearchParams(search)
      withParam(next, "q", term.trim())
      next.delete("page")
      pushed.current = term.trim()
      router.replace(shopHref(activeSlug, next), { scroll: false })
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [term, queryParam, search, router, activeSlug])

  // A q that changed from anywhere but this field — back button, a cleared
  // filter — belongs in the field too.
  useEffect(() => {
    if (queryParam === pushed.current) return
    pushed.current = queryParam
    setTerm(queryParam)
  }, [queryParam])

  const setView = (slug: string) => {
    const next = new URLSearchParams(search)
    // The first view is the default; keeping it out of the URL keeps the
    // canonical shop link clean.
    withParam(next, "view", slug === views[0]?.slug ? "" : slug)
    next.delete("page")
    router.replace(shopHref(activeSlug, next), { scroll: false })
  }

  const activeView = views.find((view) => view.slug === params.get("view")) ?? views[0]

  const [draft, setDraft] = useState<Draft | null>(null)
  const filterRef = useRef<HTMLButtonElement>(null)
  const activeCount =
    (params.has("availability") ? 1 : 0) +
    (params.has("size") ? 1 : 0) +
    (params.has("sort") ? 1 : 0) +
    (activeSlug !== "all" ? 1 : 0)

  const applyDraft = () => {
    if (!draft) return
    const next = new URLSearchParams(search)
    withParam(next, "availability", draft.availability)
    withParam(next, "size", draft.size)
    withParam(next, "sort", draft.sort)
    next.delete("page")
    setDraft(null)
    router.replace(shopHref(draft.collection, next), { scroll: false })
  }

  // Clearing keeps what the bar itself owns — the search term and the view.
  const clearFilters = () => {
    const next = new URLSearchParams()
    withParam(next, "q", params.get("q") ?? "")
    withParam(next, "view", params.get("view") ?? "")
    setDraft(null)
    router.replace(shopHref("all", next), { scroll: false })
  }

  return (
    <div className="sf-shopbar-dock" data-hook="shop-bar">
      <div className="sf-shopbar">
        <div className="sf-shopbar-search">
          <IconSearch size={16} />
          <label className="ui-visually-hidden" htmlFor="shop-q">
            {copy.collections.filter.search}
          </label>
          <input
            id="shop-q"
            type="search"
            name="q"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder={copy.collections.filter.searchPlaceholder}
            autoComplete="off"
            className="sf-shopbar-input"
          />
        </div>

        <div className="sf-shopbar-tools">
          <span className="ui-visually-hidden" id="shop-view-label">
            {copy.collections.filter.view}
          </span>
          <Listbox
            id="shop-view"
            className="sf-shopbar-view"
            labelledBy="shop-view-label"
            value={activeView?.slug ?? ""}
            options={views.map((view) => ({ value: view.slug, label: view.label }))}
            onChange={setView}
          />
          {/* A toggle, not a launcher: the panel it opens is part of this bar,
              so the button owns aria-expanded and names the region below. */}
          <button
            type="button"
            id="shop-filter-toggle"
            ref={filterRef}
            className="sf-shopbar-filter"
            data-active={activeCount > 0 || undefined}
            aria-expanded={draft !== null}
            aria-controls={FILTER_PANEL_ID}
            onClick={() =>
              setDraft((current) =>
                current
                  ? null
                  : {
                      collection: activeSlug,
                      availability: params.get("availability") ?? "",
                      size: params.get("size") ?? "",
                      sort: params.get("sort") ?? "",
                    },
              )
            }
          >
            <IconFilter size={16} />
            {/* The label is its own element so the hover rule can be drawn
                under the word alone, leaving the sliders above it clear. */}
            <span className="sf-shopbar-filter-label">{copy.collections.filter.open}</span>
            {activeCount > 0 ? <span className="sf-shopbar-count">{activeCount}</span> : null}
          </button>
        </div>
      </div>

      <Panel
        id={FILTER_PANEL_ID}
        variant="filter"
        open={draft !== null}
        onClose={() => setDraft(null)}
        labelledBy="shop-filter-toggle"
        triggerRef={filterRef}
      >
        {draft ? (
          <>
            <div className="sf-filter-fields">
              {collections.length > 0 ? (
                <div className="sf-filter">
                  <span className="sf-filter-label" id="filter-collection-label">
                    {copy.collections.filter.collection}
                  </span>
                  <Listbox
                    id="filter-collection"
                    labelledBy="filter-collection-label"
                    value={draft.collection}
                    options={[
                      { value: "all", label: copy.collections.filter.collectionAll },
                      ...collections.map((collection) => ({
                        value: collection.slug,
                        label: collection.name,
                      })),
                    ]}
                    onChange={(collection) => setDraft({ ...draft, collection })}
                  />
                </div>
              ) : null}

              <div className="sf-filter">
                <span className="sf-filter-label" id="filter-availability-label">
                  {copy.collections.filter.availability}
                </span>
                <Listbox
                  id="filter-availability"
                  labelledBy="filter-availability-label"
                  value={draft.availability}
                  options={[
                    { value: "", label: copy.collections.filter.availabilityAll },
                    { value: "in_stock", label: copy.collections.filter.availabilityInStock },
                  ]}
                  onChange={(availability) => setDraft({ ...draft, availability })}
                />
              </div>

              <div className="sf-filter">
                <span className="sf-filter-label" id="filter-size-label">
                  {copy.collections.filter.size}
                </span>
                <Listbox
                  id="filter-size"
                  labelledBy="filter-size-label"
                  value={draft.size}
                  options={[
                    { value: "", label: copy.collections.filter.sizeAll },
                    ...SIZES.map((size) => ({ value: size, label: size })),
                  ]}
                  onChange={(size) => setDraft({ ...draft, size })}
                />
              </div>

              <div className="sf-filter">
                <span className="sf-filter-label" id="filter-sort-label">
                  {copy.collections.filter.sort}
                </span>
                <Listbox
                  id="filter-sort"
                  labelledBy="filter-sort-label"
                  value={draft.sort}
                  options={[
                    { value: "", label: copy.collections.filter.sortDefault },
                    { value: "featured", label: copy.collections.filter.sortFeatured },
                    { value: "newest", label: copy.collections.filter.sortNewest },
                    { value: "price_asc", label: copy.collections.filter.sortPriceAsc },
                    { value: "price_desc", label: copy.collections.filter.sortPriceDesc },
                  ]}
                  onChange={(sort) => setDraft({ ...draft, sort })}
                />
              </div>
            </div>

            <div className="sf-filter-actions">
              <button type="button" className="sf-filter-action" onClick={clearFilters}>
                {copy.collections.filter.clear}
              </button>
              <button
                type="button"
                className="sf-filter-action sf-filter-action--primary"
                onClick={applyDraft}
              >
                {copy.collections.filter.apply}
              </button>
            </div>
          </>
        ) : null}
      </Panel>
    </div>
  )
}
