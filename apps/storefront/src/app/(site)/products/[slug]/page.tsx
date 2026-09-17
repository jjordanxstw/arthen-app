import type { Metadata } from "next"
import { headers } from "next/headers"
import { notFound } from "next/navigation"
import { RevealObserver } from "@/components/fx/RevealObserver"
import { BuyBox } from "@/components/product/BuyBox"
import { Gallery } from "@/components/product/Gallery"
import { ProductDetails } from "@/components/product/ProductDetails"
import { ProductGrid } from "@/components/product/ProductGrid"
import { ProductReviews } from "@/components/product/ProductReviews"
import { SizeChartTable } from "@/components/product/SizeChartTable"
import { copy } from "@/copy"
import { fetchProduct, fetchProductReviews, fetchProducts } from "@/lib/api"
import { SITE_URL } from "@/lib/env"
import { ogImageUrl } from "@/lib/media"
import { brandCase } from "@/lib/seo"
import { getSite } from "@/lib/site"
import { breadcrumbLd, productLd } from "@/lib/structured-data"

interface Props {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const product = await fetchProduct(slug)
  // Thrown here (before streaming starts) so the response is a real 404.
  if (!product) notFound()
  return {
    title: brandCase(product.seo.title ?? product.name),
    description: product.seo.description ?? product.subtitle ?? undefined,
    alternates: { canonical: `/products/${slug}` },
    openGraph: product.images[0]
      ? {
          type: "website",
          url: `${SITE_URL}/products/${slug}`,
          images: [{ url: ogImageUrl(product.images[0].key), width: 1200, height: 630 }],
        }
      : undefined,
    twitter: product.images[0]
      ? { card: "summary_large_image", images: [ogImageUrl(product.images[0].key)] }
      : undefined,
  }
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params
  const product = await fetchProduct(slug)
  if (!product) notFound()

  const nonce = (await headers()).get("x-nonce") ?? undefined
  const [related, site, reviews] = await Promise.all([
    fetchProducts({ page: 1 }),
    getSite(),
    fetchProductReviews(product.id),
  ])
  const alsoLike = related.items.filter((card) => card.slug !== slug).slice(0, 4)

  return (
    <article className="sf-product" data-hook="product-page">
      <script
        nonce={nonce}
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD has no other injection point
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            productLd(product, site),
            breadcrumbLd([
              { name: site.brandName, path: "/" },
              { name: "Shop", path: "/collections/all" },
              { name: product.name, path: `/products/${slug}` },
            ]),
          ]),
        }}
      />
      <div className="sf-product-layout">
        <Gallery images={product.images} />
        <BuyBox product={product} />
        <ProductDetails product={product} />
      </div>

      <RevealObserver>
        {product.sizeChart ? (
          <div data-reveal>
            <SizeChartTable chart={product.sizeChart} />
          </div>
        ) : null}

        <ProductReviews items={reviews.items} rating={product.rating} />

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
