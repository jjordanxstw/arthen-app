"use client"

import type { CollectionView, ProductFacets } from "@arthen/contracts"
import { Checkbox, IconChevronDown, IconFilter, IconSearch, Listbox } from "@arthen/ui"
import { useRouter, useSearchParams } from "next/navigation"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { Panel } from "@/components/chrome/Panel"
import { copy } from "@/copy"
import type { ResolvedListingView } from "@/lib/listing"

/** The ladder the panel prints sizes in when the API has not said which sizes
 *  this shelf actually carries. Ordering only — the vocabulary is the data's. */
const SIZES = ["S", "M", "L", "XL", "XXL"]

/* In stock, then pre-order, then sold out: what you can have now, what you can
   have later, what you cannot have. The three are OR'd, and pre-order overlaps
   the other two deliberately — see availabilityFilterSchema. */
const AVAILABILITY_ORDER = ["in_stock", "preorder", "out_of_stock"]

const AVAILABILITY_LABELS: Record<string, string> = {
  in_stock: copy.collections.filter.availabilityInStock,
  preorder: copy.collections.filter.availabilityPreorder,
  out_of_stock: copy.collections.filter.availabilityOutOfStock,
}

const SORT_OPTIONS = [
  { value: "", label: copy.collections.filter.sortDefault },
  { value: "featured", label: copy.collections.filter.sortFeatured },
  { value: "newest", label: copy.collections.filter.sortNewest },
  { value: "price_asc", label: copy.collections.filter.sortPriceAsc },
  { value: "price_desc", label: copy.collections.filter.sortPriceDesc },
]

const shopHref = (slug: string, next: URLSearchParams) =>
  `/collections/${slug}${next.size > 0 ? `?${next}` : ""}`

const withParam = (next: URLSearchParams, key: string, value: string) => {
  if (value) next.set(key, value)
  else next.delete(key)
}

/** A facet is the same key repeated, so it cannot be written with set() —
 *  which collapses every occurrence into whichever value came last. */
const withParams = (next: URLSearchParams, key: string, values: string[]) => {
  next.delete(key)
  for (const value of values) next.append(key, value)
}

/** Ticking and unticking, but the result is kept in the facet's own order
 *  rather than the order the boxes were clicked — two visitors who tick the
 *  same two boxes should end up looking at the same URL. */
const toggle = (order: string[], values: string[], value: string): string[] => {
  const picked = new Set(values)
  if (picked.has(value)) picked.delete(value)
  else picked.add(value)
  return order.filter((one) => picked.has(one))
}

/** null where the API has not said — the boxes then carry no number rather
 *  than a zero they cannot justify, and none of them go dead. */
const countOf = (buckets: { value: string; count: number }[] | undefined, value: string) =>
  buckets ? (buckets.find((bucket) => bucket.value === value)?.count ?? 0) : null

interface Draft {
  collection: string
  availability: string[]
  size: string[]
  sort: string
}

type Section = "collection" | "availability" | "size" | "sort"

const FILTER_PANEL_ID = "shop-filter-panel"

/** One question in the panel: a heading that folds, and its answers under it.
 *  Folded, the four questions fit the column without a scroll; open, only the
 *  one being answered takes any room. */
function FilterSection({
  name,
  label,
  open,
  onToggle,
  children,
}: {
  name: Section
  label: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <div className="sf-filter">
      <h3 className="sf-filter-heading">
        <button
          type="button"
          className="sf-filter-summary"
          aria-expanded={open}
          aria-controls={`filter-${name}-options`}
          onClick={onToggle}
        >
          <span className="sf-filter-summary-label">{label}</span>
          <IconChevronDown size={14} className="sf-filter-caret" />
        </button>
      </h3>
      <div id={`filter-${name}-options`} className="sf-filter-options" hidden={!open}>
        {children}
      </div>
    </div>
  )
}

/** A box with the number it would bring in printed beside it. The count sits
 *  INSIDE the label, so it is read out as part of the answer rather than as a
 *  stray digit after it. */
function FilterBox({
  label,
  count,
  checked,
  onChange,
}: {
  label: string
  count: number | null
  checked: boolean
  onChange: () => void
}) {
  return (
    <Checkbox
      className="sf-filter-box"
      checked={checked}
      // A zero that is not already ticked leads nowhere. A zero that IS ticked
      // has to stay usable, or the visitor is left holding the box they
      // narrowed the shop to nothing with and no way to let go of it.
      disabled={count === 0 && !checked}
      onChange={onChange}
      label={
        <>
          <span className="sf-filter-box-name">{label}</span>
          {count === null ? null : (
            <>
              {/* Bracketed, so the figure reads as an aside about the answer
                  beside it rather than as a second thing to choose. Hidden
                  from a screen reader, which gets the spelled-out count in
                  the label below instead. */}
              <span className="sf-filter-box-count" aria-hidden="true">
                ({count})
              </span>
              <span className="ui-visually-hidden">{copy.collections.filter.count(count)}</span>
            </>
          )}
        </>
      }
    />
  )
}

/** The single-answer questions. There is no Radio primitive, and the box is
 *  drawn square like the checkbox rather than round: nothing else in this
 *  system carries a radius. */
function FilterRadio({
  group,
  value,
  current,
  label,
  onChange,
}: {
  group: string
  value: string
  current: string
  label: string
  onChange: (value: string) => void
}) {
  return (
    <label className="sf-filter-radio">
      <input
        type="radio"
        className="sf-filter-radio-input"
        name={group}
        value={value}
        checked={current === value}
        onChange={() => onChange(value)}
      />
      <span className="sf-filter-radio-box" aria-hidden="true" />
      <span className="sf-filter-box-name">{label}</span>
    </label>
  )
}

/**
 * A second band of chrome under the masthead: the search field at the start,
 * the owner's view dropdown and the filter button at the end. Everything else
 * — collection, availability, size, sort — lives behind that button, so the
 * shop opens on product rather than on chrome.
 *
 * The band sticks, and the filter opens *inside* it as a panel rather than as
 * a drawer over the page: the rule under the bar becomes the rule over the
 * panel, so the two read as one piece of chrome carrying on, the wordmark is
 * never covered, and nothing the visitor was looking at moves. At desk width
 * that panel stands as a column against the sheet's right edge rather than as
 * a band across it — see .sf-panel--filter.
 *
 * The collection is the route (/collections/<slug> already scopes the query),
 * so picking one navigates; the rest are searchParams, and the two facets are
 * the same key repeated.
 */
export function ShopBar({
  views,
  collections = [],
  activeSlug = "all",
  facets,
}: {
  views: ResolvedListingView[]
  collections?: CollectionView[]
  activeSlug?: string
  facets?: ProductFacets
}) {
  const router = useRouter()
  const params = useSearchParams()

  const queryParam = params.get("q") ?? ""
  const [term, setTerm] = useState(queryParam)
  // What we last pushed to the URL ourselves. Without it the echo of our own
  // replace would reset the field to a value the visitor has already typed past.
  const pushed = useRef(queryParam)

  const search = params.toString()

  // The grid is a server render, so the query is committed when the visitor
  // says they are done — on Enter — rather than on a timer after every
  // keystroke. One search, one request, at a moment they chose.
  const commitSearch = (value: string) => {
    const next = new URLSearchParams(search)
    withParam(next, "q", value)
    next.delete("page")
    pushed.current = value
    router.replace(shopHref(activeSlug, next), { scroll: false })
  }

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
  const [open, setOpen] = useState<Record<Section, boolean>>({
    collection: false,
    availability: true,
    size: false,
    sort: false,
  })
  const filterRef = useRef<HTMLButtonElement>(null)

  // Every value the visitor has picked, not every facet they have touched: two
  // sizes are two filters, and a badge reading "1" for both would be exactly
  // the lie it exists to prevent.
  const activeCount =
    params.getAll("availability").length +
    params.getAll("size").length +
    (params.has("sort") ? 1 : 0) +
    (activeSlug !== "all" ? 1 : 0)

  const sizeBuckets: { value: string; count: number | null }[] =
    facets?.size ?? SIZES.map((value) => ({ value, count: null }))
  const sizeOrder = sizeBuckets.map((bucket) => bucket.value)

  const openPanel = () => {
    const availability = params.getAll("availability")
    const size = params.getAll("size")
    const sort = params.get("sort") ?? ""
    // A question already answered opens showing its answer. Availability opens
    // regardless — it is the one a shop is filtered by first.
    setOpen({
      collection: activeSlug !== "all",
      availability: true,
      size: size.length > 0,
      sort: sort !== "",
    })
    setDraft({ collection: activeSlug, availability, size, sort })
  }

  const applyDraft = () => {
    if (!draft) return
    const next = new URLSearchParams(search)
    withParams(next, "availability", draft.availability)
    withParams(next, "size", draft.size)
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

  const fold = (section: Section) => () =>
    setOpen((current) => ({ ...current, [section]: !current[section] }))

  return (
    <div className="sf-shopbar-dock" data-hook="shop-bar">
      <div className="sf-shopbar">
        {/* A real form, so Enter means what it means everywhere else, inside
            the landmark that says what it is for. <search> carries no box of
            its own — display: contents — so the form stays a flex item of the
            band exactly as the div it replaced was. */}
        <search className="sf-shopbar-landmark">
          <form
            className="sf-shopbar-search"
            onSubmit={(event) => {
              event.preventDefault()
              commitSearch(term.trim())
            }}
          >
            {/* The magnifier is the submit control, not an ornament. iOS
                shows a one-field form the accessory bar's "Done", which blurs
                without submitting, and the return key on that keyboard reads
                "return" — so a visitor who does not already know to press it
                is left looking at a term that never ran. */}
            <button
              type="submit"
              className="sf-shopbar-run"
              aria-label={copy.collections.filter.submit}
            >
              <IconSearch size={16} />
            </button>
            <label className="ui-visually-hidden" htmlFor="shop-q">
              {copy.collections.filter.search}
            </label>
            <input
              id="shop-q"
              type="search"
              name="q"
              value={term}
              onChange={(event) => {
                const value = event.target.value
                setTerm(value)
                // Emptying the field is its own instruction — the × a search
                // input carries, or a held backspace. Waiting for an Enter that
                // is never coming would leave the sheet narrowed by a query the
                // visitor can no longer see.
                if (value === "" && queryParam !== "") commitSearch("")
              }}
              // Leaving the field says the same thing pressing return says,
              // and on iOS "Done" is a blur — so commit rather than drop it.
              onBlur={() => {
                const value = term.trim()
                if (value !== queryParam) commitSearch(value)
              }}
              placeholder={copy.collections.filter.searchPlaceholder}
              autoComplete="off"
              // Labels the return key "search" instead of "return".
              enterKeyHint="search"
              className="sf-shopbar-input"
            />
          </form>
        </search>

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
            onClick={() => (draft ? setDraft(null) : openPanel())}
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
                <FilterSection
                  name="collection"
                  label={copy.collections.filter.collection}
                  open={open.collection}
                  onToggle={fold("collection")}
                >
                  <FilterRadio
                    group="filter-collection"
                    value="all"
                    current={draft.collection}
                    label={copy.collections.filter.collectionAll}
                    onChange={(collection) => setDraft({ ...draft, collection })}
                  />
                  {collections.map((collection) => (
                    <FilterRadio
                      key={collection.slug}
                      group="filter-collection"
                      value={collection.slug}
                      current={draft.collection}
                      label={collection.name}
                      onChange={(slug) => setDraft({ ...draft, collection: slug })}
                    />
                  ))}
                </FilterSection>
              ) : null}

              <FilterSection
                name="availability"
                label={copy.collections.filter.availability}
                open={open.availability}
                onToggle={fold("availability")}
              >
                {AVAILABILITY_ORDER.map((value) => (
                  <FilterBox
                    key={value}
                    label={AVAILABILITY_LABELS[value] ?? value}
                    count={countOf(facets?.availability, value)}
                    checked={draft.availability.includes(value)}
                    onChange={() =>
                      setDraft({
                        ...draft,
                        availability: toggle(AVAILABILITY_ORDER, draft.availability, value),
                      })
                    }
                  />
                ))}
              </FilterSection>

              <FilterSection
                name="size"
                label={copy.collections.filter.size}
                open={open.size}
                onToggle={fold("size")}
              >
                {sizeBuckets.map((bucket) => (
                  <FilterBox
                    key={bucket.value}
                    label={bucket.value}
                    count={bucket.count}
                    checked={draft.size.includes(bucket.value)}
                    onChange={() =>
                      setDraft({ ...draft, size: toggle(sizeOrder, draft.size, bucket.value) })
                    }
                  />
                ))}
              </FilterSection>

              <FilterSection
                name="sort"
                label={copy.collections.filter.sort}
                open={open.sort}
                onToggle={fold("sort")}
              >
                {SORT_OPTIONS.map((option) => (
                  <FilterRadio
                    key={option.value || "default"}
                    group="filter-sort"
                    value={option.value}
                    current={draft.sort}
                    label={option.label}
                    onChange={(sort) => setDraft({ ...draft, sort })}
                  />
                ))}
              </FilterSection>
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
