import { Button, Input } from "@arthen/ui"
import type { Metadata } from "next"
import Form from "next/form"
import { ProductGrid } from "@/components/product/ProductGrid"
import { EmptyState } from "@/components/shared/states"
import { copy } from "@/copy"
import { fetchProducts } from "@/lib/api"

export const metadata: Metadata = { title: copy.search.title }

interface Props {
  searchParams: Promise<{ q?: string }>
}

/** Postgres full-text search over the catalog (spec §11.3). */
export default async function SearchPage({ searchParams }: Props) {
  const { q } = await searchParams
  const results = q ? await fetchProducts({ q, page: 1 }) : null

  return (
    <div className="sf-container sf-page" data-hook="search">
      <h1 className="sf-page-title">{copy.search.title}</h1>
      <Form action="/search" className="sf-search-form">
        <label className="ui-visually-hidden" htmlFor="search-q">
          {copy.search.title}
        </label>
        <Input
          id="search-q"
          type="search"
          name="q"
          defaultValue={q ?? ""}
          placeholder={copy.search.placeholder}
          autoComplete="off"
        />
        <Button type="submit" variant="secondary">
          {copy.search.button}
        </Button>
      </Form>

      {q && results ? (
        results.items.length > 0 ? (
          <>
            <p className="sf-search-count">{copy.search.resultsFor(q)}</p>
            <ProductGrid products={results.items} />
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
