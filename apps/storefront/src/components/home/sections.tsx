import type { FaqItemView, ResolvedHomeSection, ReviewView } from "@arthen/contracts"
import { Accordion, FeatureIcon } from "@arthen/ui"
import Image from "next/image"
import Link from "next/link"
import { copy } from "@/copy"
import { GateSection } from "../gate/GateContent"
import { ProductGrid } from "../product/ProductGrid"
import { NewsletterForm } from "../shared/NewsletterForm"
import { ReviewsCarousel, Stars } from "./ReviewsCarousel"

/** Renderer for every home_sections.type (spec §11.3). */
export function HomeSection({ section, index }: { section: ResolvedHomeSection; index: number }) {
  switch (section.type) {
    case "hero":
      return <Hero content={section.content} priority={index <= 1} />
    case "product_grid":
      return (
        <section className="sf-section sf-container" data-section="product_grid">
          {section.title ? <h2 className="sf-section-title">{section.title}</h2> : null}
          <ProductGrid products={section.products} priorityCount={index <= 2 ? 2 : 0} />
        </section>
      )
    case "editorial":
      return <Editorial content={section.content} />
    case "image_banner":
      return <ImageBanner content={section.content} />
    case "feature_row":
      return <FeatureRow content={section.content} />
    case "faq":
      return <FaqSection title={section.content.title} items={section.items} />
    case "reviews":
      return (
        <ReviewsSection
          title={section.content.title}
          summary={section.summary}
          reviews={section.reviews}
        />
      )
    case "newsletter":
      return <Newsletter content={section.content} />
    case "gate":
      return <GateSection content={section.content} />
    default:
      return null
  }
}

function Hero({
  content,
  priority,
}: {
  content: Extract<ResolvedHomeSection, { type: "hero" }>["content"]
  priority: boolean
}) {
  return (
    <section className="sf-hero" data-section="hero">
      <Image
        src={content.imageKey}
        alt=""
        width={2400}
        height={1400}
        priority={priority}
        sizes="100vw"
        className="sf-hero-image"
      />
      <div className="sf-hero-scrim" aria-hidden="true" />
      <div className="sf-hero-content sf-container">
        {content.heading ? <h1 className="sf-hero-heading">{content.heading}</h1> : null}
        {content.subheading ? <p className="sf-hero-subheading">{content.subheading}</p> : null}
        {content.ctaLabel && content.ctaHref ? (
          <Link href={content.ctaHref} className="ui-button ui-button--primary ui-button--base">
            {content.ctaLabel}
          </Link>
        ) : null}
      </div>
    </section>
  )
}

function Editorial({
  content,
}: {
  content: Extract<ResolvedHomeSection, { type: "editorial" }>["content"]
}) {
  return (
    <section className="sf-editorial sf-container" data-section="editorial">
      {content.heading ? <h2 className="sf-editorial-heading">{content.heading}</h2> : null}
      <p className="sf-editorial-body">{content.body}</p>
      {content.ctaLabel && content.ctaHref ? (
        <Link href={content.ctaHref} className="sf-text-link">
          {content.ctaLabel} →
        </Link>
      ) : null}
    </section>
  )
}

function ImageBanner({
  content,
}: {
  content: Extract<ResolvedHomeSection, { type: "image_banner" }>["content"]
}) {
  const image = (
    <Image
      src={content.imageKey}
      alt={content.caption ?? ""}
      width={2400}
      height={1080}
      sizes="100vw"
      loading="lazy"
      className="sf-banner-image"
    />
  )
  return (
    <section className="sf-banner" data-section="image_banner">
      {content.href ? <Link href={content.href}>{image}</Link> : image}
      {content.caption ? <p className="sf-banner-caption sf-container">{content.caption}</p> : null}
    </section>
  )
}

function FeatureRow({
  content,
}: {
  content: Extract<ResolvedHomeSection, { type: "feature_row" }>["content"]
}) {
  return (
    <section className="sf-features sf-container" data-section="feature_row">
      <ul className="sf-features-list">
        {content.items.map((item) => (
          <li className="sf-feature" key={item.label}>
            <FeatureIcon name={item.icon} size={28} className="sf-feature-icon" />
            <p className="sf-feature-label">{item.label}</p>
            {item.description ? <p className="sf-feature-desc">{item.description}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

function FaqSection({ title, items }: { title?: string; items: FaqItemView[] }) {
  if (items.length === 0) return null
  return (
    <section className="sf-faq sf-container" data-section="faq">
      {title ? <h2 className="sf-section-title">{title}</h2> : null}
      <Accordion
        items={items.map((item) => ({
          id: item.id,
          title: item.question,
          content: <p>{item.answer}</p>,
        }))}
      />
    </section>
  )
}

function ReviewsSection({
  title,
  summary,
  reviews,
}: {
  title?: string
  summary: { average: number; count: number }
  reviews: ReviewView[]
}) {
  if (reviews.length === 0) return null
  return (
    <section className="sf-reviews sf-container" data-section="reviews">
      <div className="sf-reviews-head">
        {title ? <h2 className="sf-section-title">{title}</h2> : null}
        <p className="sf-reviews-summary">
          <Stars rating={summary.average} />
          <span>
            {summary.average} · {summary.count} {copy.home.reviewsAverageSuffix}
          </span>
        </p>
      </div>
      <ReviewsCarousel reviews={reviews} />
    </section>
  )
}

function Newsletter({
  content,
}: {
  content: Extract<ResolvedHomeSection, { type: "newsletter" }>["content"]
}) {
  return (
    <section className="sf-newsletter" data-section="newsletter">
      <div className="sf-container sf-newsletter-inner">
        {content.heading ? <h2 className="sf-section-title">{content.heading}</h2> : null}
        {content.subheading ? <p className="sf-newsletter-sub">{content.subheading}</p> : null}
        <NewsletterForm source="home" />
      </div>
    </section>
  )
}
