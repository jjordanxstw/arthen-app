import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { copy } from "@/copy"
import { fetchCollections, fetchProducts } from "@/lib/api"

export const metadata: Metadata = { title: "Lookbook" }

interface Props {
  searchParams: Promise<{ collection?: string }>
}

/**
 * Full-bleed vertical image sequence pulled from a collection: the first
 * active collection by the admin's sort order, or ?collection=<slug>.
 * Each product contributes its main and hover image.
 */
export default async function LookbookPage({ searchParams }: Props) {
  const { collection: requested } = await searchParams
  const { items: collections } = await fetchCollections()
  const collection = collections.find((c) => c.slug === requested) ?? collections[0] ?? null
  const products = collection
    ? (await fetchProducts({ collection: collection.slug, page: 1 })).items
    : []

  const frames = products.flatMap((product) =>
    [product.image, product.hoverImage]
      .filter((image): image is NonNullable<typeof image> => image !== null)
      .map((image, index) => ({
        key: `${product.slug}-${index}`,
        slug: product.slug,
        name: product.name,
        image,
      })),
  )

  if (frames.length === 0) {
    return (
      <div className="sf-lookbook-empty" data-hook="lookbook-empty">
        <p>{copy.lookbook.empty}</p>
      </div>
    )
  }

  return (
    <div className="sf-lookbook-seq">
      <h1 className="ui-visually-hidden">
        {copy.lookbook.title}
        {collection ? ` — ${collection.name}` : ""}
      </h1>
      {frames.map((frame, index) => (
        <figure className="sf-lookbook-figure" key={frame.key}>
          <Image
            src={frame.image.key}
            alt={frame.image.alt}
            width={frame.image.width}
            height={frame.image.height}
            sizes="100vw"
            priority={index === 0}
            loading={index === 0 ? undefined : "lazy"}
            className="sf-lookbook-image"
          />
          <figcaption>
            <Link href={`/products/${frame.slug}`} className="sf-lookbook-caption">
              {frame.name}
            </Link>
          </figcaption>
        </figure>
      ))}
    </div>
  )
}
