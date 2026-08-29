import type { Metadata } from "next"
import Form from "next/form"
import { RevealObserver } from "@/components/fx/RevealObserver"
import { ProductGrid } from "@/components/product/ProductGrid"
import { SearchTerminal } from "@/components/search/SearchTerminal"
import { EmptyState } from "@/components/shared/states"
import { copy } from "@/copy"
import { fetchProducts } from "@/lib/api"

export const metadata: Metadata = { title: copy.search.title }

interface Props {
  searchParams: Promise<{ q?: string }>
}

/** Postgres full-text search over the catalog (spec §11.3), dressed as the
 *  archive's command line. */
export default async function SearchPage({ searchParams }: Props) {
  const { q } = await searchParams
  const results = q ? await fetchProducts({ q, page: 1 }) : null

  return (
    <div className="sf-container sf-page" data-hook="search">
      <h1 className="sf-page-title">{copy.search.title}</h1>
      <Form action="/search" className="sf-search-form">
        <SearchTerminal defaultValue={q ?? ""} />
      </Form>

      {q && results ? (
        results.items.length > 0 ? (
          <>
            <p className="sf-search-count">{copy.search.found(results.items.length, q)}</p>
            <RevealObserver>
              <ProductGrid products={results.items} />
            </RevealObserver>
          </>
        ) : (
          <EmptyState
            title={copy.search.noResults(q)}
            cta={copy.search.browseAll}
            href="/collections/all"
          />
        )
      ) : null}
    </div>
  )
}
