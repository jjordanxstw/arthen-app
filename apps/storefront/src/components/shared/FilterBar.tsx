"use client"

import { Listbox } from "@arthen/ui"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { copy } from "@/copy"

const SIZES = ["S", "M", "L", "XL", "XXL"]

/**
 * Availability / size / sort filters, read from and written to searchParams
 * (spec §11.3) — works identically with one product or fifty. The dropdowns
 * are the hand-rolled Listbox primitive, not native selects, so the popup
 * obeys the design system on every platform.
 */
export function FilterBar() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString())
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete("page")
    router.replace(`${pathname}${next.size > 0 ? `?${next}` : ""}`, { scroll: false })
  }

  const hasFilters = params.has("availability") || params.has("size") || params.has("sort")

  return (
    <form className="sf-filterbar" data-hook="filter-bar" onSubmit={(e) => e.preventDefault()}>
      <div className="sf-filter">
        <span className="sf-filter-label" id="filter-availability-label">
          {copy.collections.filter.availability}
        </span>
        <Listbox
          id="filter-availability"
          labelledBy="filter-availability-label"
          value={params.get("availability") ?? ""}
          options={[
            { value: "", label: copy.collections.filter.availabilityAll },
            { value: "in_stock", label: copy.collections.filter.availabilityInStock },
          ]}
          onChange={(value) => set("availability", value)}
        />
      </div>

      <div className="sf-filter">
        <span className="sf-filter-label" id="filter-size-label">
          {copy.collections.filter.size}
        </span>
        <Listbox
          id="filter-size"
          labelledBy="filter-size-label"
          value={params.get("size") ?? ""}
          options={[
            { value: "", label: copy.collections.filter.sizeAll },
            ...SIZES.map((size) => ({ value: size, label: size })),
          ]}
          onChange={(value) => set("size", value)}
        />
      </div>

      <div className="sf-filter">
        <span className="sf-filter-label" id="filter-sort-label">
          {copy.collections.filter.sort}
        </span>
        <Listbox
          id="filter-sort"
          labelledBy="filter-sort-label"
          value={params.get("sort") ?? "featured"}
          options={[
            { value: "featured", label: copy.collections.filter.sortFeatured },
            { value: "newest", label: copy.collections.filter.sortNewest },
            { value: "price_asc", label: copy.collections.filter.sortPriceAsc },
            { value: "price_desc", label: copy.collections.filter.sortPriceDesc },
          ]}
          onChange={(value) => set("sort", value)}
        />
      </div>

      {hasFilters ? (
        <button type="button" className="sf-text-link" onClick={() => router.replace(pathname)}>
          {copy.collections.filter.clear}
        </button>
      ) : null}
    </form>
  )
}
