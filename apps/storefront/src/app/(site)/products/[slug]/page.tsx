import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { RevealObserver } from "@/components/fx/RevealObserver"
import { BuyBox } from "@/components/product/BuyBox"
import { Gallery } from "@/components/product/Gallery"
import { ProductGrid } from "@/components/product/ProductGrid"
import { SizeChartTable } from "@/components/product/SizeChartTable"
import { copy } from "@/copy"
import { fetchProduct, fetchProducts } from "@/lib/api"

interface Props {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const product = await fetchProduct(slug)
  // Thrown here (before streaming starts) so the response is a real 404.
  if (!product) notFound()
  return {
    title: product.seo.title ?? product.name,
    description: product.seo.description ?? product.subtitle ?? undefined,
    openGraph: product.images[0]
      ? { images: [{ url: `/dev-media/${product.images[0].key}` }] }
      : undefined,
  }
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params
  const product = await fetchProduct(slug)
  if (!product) notFound()

  const related = await fetchProducts({ page: 1 })
  const alsoLike = related.items.filter((card) => card.slug !== slug).slice(0, 4)

  return (
    <article className="sf-product" data-hook="product-page">
      <div className="sf-product-layout">
        <Gallery images={product.images} />
        <BuyBox product={product} />
      </div>

      <RevealObserver>
        {product.sizeChart ? (
          <div data-reveal>
            <SizeChartTable chart={product.sizeChart} />
          </div>
        ) : null}

        {alsoLike.length > 0 ? (
          <section className="sf-section sf-container" data-hook="also-like" data-reveal>
            <h2 className="sf-section-title">{copy.product.alsoLike}</h2>
            <ProductGrid products={alsoLike} />
          </section>
        ) : null}
      </RevealObserver>
    </article>
  )
}
