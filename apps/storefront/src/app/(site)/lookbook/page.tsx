import type { Metadata } from "next"
import { type LookbookFrame, LookbookSplit } from "@/components/lookbook/LookbookSplit"
import { copy } from "@/copy"
import { fetchCollections, fetchProducts } from "@/lib/api"
import { brandCase } from "@/lib/seo"

export const metadata: Metadata = { title: brandCase("Lookbook") }

interface Props {
  searchParams: Promise<{ collection?: string }>
}

/**
 * A collection's frames, one held large beside a grid of the rest. The newest
 * collection by default (the API orders them that way), or ?collection=<slug>.
 * Each product contributes its main and its hover image.
 */
export default async function LookbookPage({ searchParams }: Props) {
  const { collection: requested } = await searchParams
  const { items: collections } = await fetchCollections()
  const collection = collections.find((c) => c.slug === requested) ?? collections[0] ?? null
  const products = collection
    ? (await fetchProducts({ collection: collection.slug, page: 1 })).items
    : []

  const frames: LookbookFrame[] = products.flatMap((product) =>
    [product.image, product.hoverImage]
      .filter((image): image is NonNullable<typeof image> => image !== null)
      .map((image, index) => ({
        key: `${product.slug}-${index}`,
        slug: product.slug,
        name: product.name,
        image,
      })),
  )

  return (
    // No container and no page: the split takes the whole glass. Held to the
    // measure it was a picture with two dead bands beside it — the frame the
    // stage needs is the window, and the strip is what the leftover width is
    // for. The chrome above and the policy strip below still keep their own
    // standoff, so this is flush without being cropped by anything.
    <div className="sf-lookbook">
      <h1 className="ui-visually-hidden">
        {copy.lookbook.title}
        {collection ? ` — ${collection.name}` : ""}
      </h1>

      {frames.length === 0 ? (
        <p className="sf-lookbook-empty" data-hook="lookbook-empty">
          {copy.lookbook.empty}
        </p>
      ) : (
        <LookbookSplit
          frames={frames}
          collections={collections}
          activeSlug={collection?.slug ?? null}
        />
      )}
    </div>
  )
}
