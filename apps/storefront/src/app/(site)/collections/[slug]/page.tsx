import type { Metadata } from "next"
import Image from "next/image"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { RevealObserver } from "@/components/fx/RevealObserver"
import { ProductGrid } from "@/components/product/ProductGrid"
import { FilterBar } from "@/components/shared/FilterBar"
import { EmptyState } from "@/components/shared/states"
import { copy } from "@/copy"
import { fetchCollection, fetchCollections, fetchProducts } from "@/lib/api"

interface Props {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ availability?: string; size?: string; sort?: string; page?: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  if (slug === "all") return { title: copy.collections.all }
  const collection = await fetchCollection(slug)
  // Thrown here (before streaming starts) so the response is a real 404.
  if (!collection) notFound()
  return {
    title: collection.seo.title ?? collection.name,
    description: collection.seo.description ?? collection.description ?? undefined,
  }
}

/** "/collections/all" is a virtual collection over every active product. */
export default async function CollectionPage({ params, searchParams }: Props) {
  const { slug } = await params
  const filters = await searchParams

  const collection = slug === "all" ? null : await fetchCollection(slug)
  if (slug !== "all" && !collection) notFound()

  // The collection list feeds the filter, and a dead API must not take the
  // shop down with it — an empty list just hides that one control.
  const collections = await fetchCollections().catch(() => ({ items: [] }))

  const products = await fetchProducts({
    ...(slug === "all" ? {} : { collection: slug }),
    availability: filters.availability,
    size: filters.size,
    sort: filters.sort,
    page: filters.page ? Number(filters.page) : 1,
  })

  return (
    <div className="sf-collection-page" data-hook="collection">
      {collection?.heroKey ? (
        <div className="sf-collection-hero">
          <Image
            src={collection.heroKey}
            alt=""
            width={2400}
            height={1080}
            priority
            sizes="100vw"
            className="sf-collection-hero-image"
          />
        </div>
      ) : null}

      <div className="sf-container sf-page">
        {/* Title and filters share one row, the filters run to its end. */}
        <header className="sf-collection-header">
          <div className="sf-collection-heading">
            <h1 className="sf-page-title">{collection ? collection.name : copy.collections.all}</h1>
            {collection?.description ? (
              <p className="sf-collection-description">{collection.description}</p>
            ) : null}
          </div>

          <Suspense fallback={null}>
            <FilterBar collections={collections.items} activeSlug={slug} />
          </Suspense>
        </header>

        {products.items.length === 0 ? (
          <EmptyState title={copy.collections.empty} cta={copy.errors.backHome} href="/" />
        ) : (
          <RevealObserver>
            <ProductGrid products={products.items} priorityCount={2} />
          </RevealObserver>
        )}
      </div>
    </div>
  )
}
