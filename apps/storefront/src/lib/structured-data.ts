import type { ProductDetail, SiteView } from "@arthen/contracts"
import { SITE_URL } from "./env"
import { ogImageUrl } from "./media"

/**
 * JSON-LD.
 *
 * What Google reads to show a price, a stock state and a breadcrumb beside a
 * result rather than a bare blue link. Emitted as a `<script type="application/
 * ld+json">` in the page body — the storefront's CSP allows that because it is
 * data, not executable script.
 *
 * Deliberately absent: `AggregateRating`. The reviews in this shop are typed in
 * by the owner, and Google's policy requires ratings markup to come from real
 * customers. Marking them up would risk a manual action over a star icon.
 */

export interface JsonLd {
  "@context": "https://schema.org"
  [key: string]: unknown
}

/** Who the shop is. Sits on every page via the root layout. */
export function organizationLd(site: SiteView): JsonLd {
  const sameAs = Object.values(site.socialLinks).filter((url): url is string => Boolean(url))
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: site.brandName,
    url: SITE_URL,
    ...(site.seo.ogImageKey ? { logo: ogImageUrl(site.seo.ogImageKey) } : {}),
    ...(site.tagline ? { description: site.tagline } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(site.contact.email || site.contact.phone
      ? {
          contactPoint: {
            "@type": "ContactPoint",
            contactType: "customer support",
            ...(site.contact.email ? { email: site.contact.email } : {}),
            ...(site.contact.phone ? { telephone: site.contact.phone } : {}),
          },
        }
      : {}),
  }
}

export function webSiteLd(site: SiteView): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: site.brandName,
    url: SITE_URL,
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/search?q={query}` },
      "query-input": "required name=query",
    },
  }
}

/**
 * A product, with its offer.
 *
 * Availability is per-variant in this shop but Schema.org wants one state for
 * the offer, so an `AggregateOffer` carries the range and the overall state:
 * if any size can still be bought, the product is available.
 */
export function productLd(product: ProductDetail, site: SiteView): JsonLd {
  const url = `${SITE_URL}/products/${product.slug}`
  const sellable = product.variants.filter((v) => v.available === null || v.available > 0)
  const prices = product.variants.map((v) => v.price.amountMinor / 100)
  const currency = product.price.currency

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.seo.description ?? product.subtitle ?? undefined,
    sku: product.variants[0]?.sku,
    url,
    image: product.images.map((image) => ogImageUrl(image.key)),
    brand: { "@type": "Brand", name: site.brandName },
    ...(product.material ? { material: product.material } : {}),
    // Only when real customers have rated it: `rating` is computed from
    // customer-sourced, approved reviews and is null otherwise, so the
    // owner-typed testimonials never become a score.
    ...(product.rating
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: product.rating.average,
            reviewCount: product.rating.count,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    offers: {
      "@type": "AggregateOffer",
      offerCount: product.variants.length,
      lowPrice: Math.min(...prices, product.price.amountMinor / 100),
      highPrice: Math.max(...prices, product.price.amountMinor / 100),
      priceCurrency: currency,
      url,
      // PreOrder is its own Schema.org state, and saying so is what keeps a
      // "ships in 6 weeks" listing from reading as a stocked one.
      availability:
        sellable.length === 0
          ? "https://schema.org/SoldOut"
          : product.sellingMode === "preorder"
            ? "https://schema.org/PreOrder"
            : "https://schema.org/InStock",
    },
  }
}

export function breadcrumbLd(trail: { name: string; path: string }[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((step, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: step.name,
      item: `${SITE_URL}${step.path}`,
    })),
  }
}

export function faqLd(items: { question: string; answer: string }[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  }
}
