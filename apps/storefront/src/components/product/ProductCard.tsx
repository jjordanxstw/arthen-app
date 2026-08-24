import type { ProductCard as ProductCardDto } from "@arthen/contracts"
import { Badge } from "@arthen/ui"
import Image from "next/image"
import Link from "next/link"
import { copy } from "@/copy"
import { price } from "@/lib/format"

/** Card per spec §11.3: image on subtle bg, hover swaps to second image,
 *  sold-out badge top-right, name + price below. */
export function ProductCard({
  product,
  priority = false,
}: {
  product: ProductCardDto
  priority?: boolean
}) {
  return (
    <Link
      href={`/products/${product.slug}`}
      className="sf-card"
      data-hook="product-card"
      data-sold-out={product.isSoldOut || undefined}
    >
      <span className="sf-card-media">
        {product.image ? (
          <>
            <Image
              src={product.image.key}
              alt={product.image.alt}
              width={product.image.width}
              height={product.image.height}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              priority={priority}
              className="sf-card-image"
            />
            {product.hoverImage ? (
              <Image
                src={product.hoverImage.key}
                alt=""
                aria-hidden="true"
                width={product.hoverImage.width}
                height={product.hoverImage.height}
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                loading="lazy"
                className="sf-card-image sf-card-image--hover"
              />
            ) : null}
          </>
        ) : (
          <span className="sf-card-placeholder" aria-hidden="true" />
        )}
        {product.isSoldOut ? (
          <Badge tone="inverse" className="sf-card-badge">
            {copy.home.soldOut}
          </Badge>
        ) : null}
      </span>
      <span className="sf-card-info">
        <span className="sf-card-name">{product.name}</span>
        <span className="sf-card-price">
          {product.compareAt ? <s className="sf-card-compare">{price(product.compareAt)}</s> : null}
          <span>{price(product.price)}</span>
        </span>
      </span>
    </Link>
  )
}
