import type { Metadata } from "next"
import Image from "next/image"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { RevealObserver } from "@/components/fx/RevealObserver"
import { ProductGrid } from "@/components/product/ProductGrid"
import { ShopBar } from "@/components/shared/ShopBar"
import { EmptyState } from "@/components/shared/states"
import { copy } from "@/copy"
import { fetchCollection, fetchCollections, fetchProducts } from "@/lib/api"
import { currentListingView, listingViews } from "@/lib/listing"
import { brandCase } from "@/lib/seo"
import { getSite } from "@/lib/site"

interface Props {
  params: Promise<{ slug: string }>
  searchParams: Promise<{
    q?: string
    view?: string
    /* Facets: the same key repeated, so a scalar here would be a lie the
       moment a visitor ticks a second box. */
    availability?: string | string[]
    size?: string | string[]
    sort?: string
    page?: string
  }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  if (slug === "all") return { title: brandCase(copy.collections.all) }
  const collection = await fetchCollection(slug)
  // Thrown here (before streaming starts) so the response is a real 404.
  if (!collection) notFound()
  return {
    title: brandCase(collection.seo.title ?? collection.name),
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

  // The view dropdown is the owner's; it sets the default ordering and whether
  // the grid is narrowed to the featured slice. A sort the shopper picked in
  // the filter drawer overrides the view's own.
  const site = await getSite()
  const views = listingViews(site.listingViews)
  const view = currentListingView(views, filters.view)

  const products = await fetchProducts({
    ...(slug === "all" ? {} : { collection: slug }),
    q: filters.q,
    availability: filters.availability,
    size: filters.size,
    featured: view?.featuredOnly ? "true" : undefined,
    sort: filters.sort ?? view?.sort,
    page: filters.page ? Number(filters.page) : 1,
  })

  /** Is the visitor looking at a narrowed shelf, or simply at an empty one?
      The view is deliberately absent: it is the owner's default ordering, not
      something the visitor set, and clearing it is not a way back. */
  const listed = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value.length > 0 : Boolean(value)
  const narrowed =
    Boolean(filters.q) ||
    slug !== "all" ||
    Boolean(filters.sort) ||
    listed(filters.availability) ||
    listed(filters.size)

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

      {/* The room names itself for screen readers and for search engines; on
          screen the shop opens straight onto the bar and the sheet. */}
      <h1 className="ui-visually-hidden">{collection ? collection.name : copy.collections.all}</h1>
      {collection?.description ? (
        <div className="sf-collection-intro">
          <p className="sf-collection-description">{collection.description}</p>
        </div>
      ) : null}

      {/* The fallback holds the band's height: an empty one would drop the
          sheet by 3rem the moment the bar hydrates. */}
      <Suspense
        fallback={
          <div className="sf-shopbar-dock">
            <div className="sf-shopbar" />
          </div>
        }
      >
        <ShopBar
          views={views}
          collections={collections.items}
          activeSlug={slug}
          facets={products.facets}
        />
      </Suspense>

      <div className="sf-frame">
        {products.items.length === 0 ? (
          /* The way back is offered only when there is something to go back
             from. On a phone the field that narrowed the shelf has scrolled
             off the top by the time this reads, so pointing at it is no
             answer; an empty shelf with nothing set is not the visitor's
             doing and gets no button. */
          <EmptyState
            title={copy.collections.empty}
            cta={narrowed ? copy.collections.emptyCta : undefined}
            href={narrowed ? "/collections/all" : undefined}
          />
        ) : (
          <RevealObserver>
            <ProductGrid products={products.items} priorityCount={2} />
          </RevealObserver>
        )}
      </div>
    </div>
  )
}
