import type { Metadata } from "next"
import Form from "next/form"
import { RevealObserver } from "@/components/fx/RevealObserver"
import { ProductGrid } from "@/components/product/ProductGrid"
import { SearchTerminal } from "@/components/search/SearchTerminal"
import { EmptyState } from "@/components/shared/states"
import { copy } from "@/copy"
import { fetchProducts } from "@/lib/api"
import { brandCase } from "@/lib/seo"

export const metadata: Metadata = { title: brandCase(copy.search.title) }

interface Props {
  searchParams: Promise<{ q?: string }>
}

/** Postgres full-text search over the catalog (spec §11.3), dressed as the
 *  archive's command line. */
export default async function SearchPage({ searchParams }: Props) {
  const { q } = await searchParams
  const results = q ? await fetchProducts({ q, page: 1 }) : null

  const hits = q && results ? results.items : []

  return (
    <div className="sf-search-page" data-hook="search">
      {/* The terminal is something to read and type into, so it keeps the
          container's measure. The results below it are a contact sheet like
          any other and get the full-bleed frame instead. */}
      <div className="sf-container sf-page">
        <h1 className="sf-page-title">{copy.search.title}</h1>
        <Form action="/search" className="sf-search-form">
          <SearchTerminal defaultValue={q ?? ""} />
        </Form>

        {q && results ? (
          hits.length > 0 ? (
            <p className="sf-search-count">{copy.search.found(hits.length, q)}</p>
          ) : (
            <EmptyState
              title={copy.search.noResults}
              cta={copy.search.browseAll}
              href="/collections/all"
            />
          )
        ) : null}
      </div>

      {hits.length > 0 ? (
        <div className="sf-frame">
          <RevealObserver>
            <ProductGrid products={hits} />
          </RevealObserver>
        </div>
      ) : null}
    </div>
  )
}
