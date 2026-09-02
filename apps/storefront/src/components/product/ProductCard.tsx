import type { ProductCard as ProductCardDto } from "@arthen/contracts"
import Image from "next/image"
import Link from "next/link"
import { copy } from "@/copy"
import { price } from "@/lib/format"

/* The sheet's own ladder, read back as widths: two up to 639, four to 1023,
   then five. From 1024 the sheet is pinned to the measure, so the tile is a
   fixed width rather than a share of the window — until the window outgrows
   the measure and it goes back to being a share. Both images read the one
   string so they can never diverge. */
const CARD_SIZES =
  "(max-width: 639px) 50vw, (max-width: 1023px) 25vw, (max-width: 1903px) 240px, 13vw"

/** Contact-sheet card: one frame and nothing else at rest — portrait on a
 *  phone, square once the sheet is wide. Hovering swaps to the second image
 *  and brings the name and price up over it, so the grid reads as pictures
 *  until the visitor asks a card what it is; below the collapse the caption
 *  simply stays printed on the picture. The sold-out overlay stays centred. */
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
        {/* The picture keeps its own box so the caption can take a band of the
            tile below it rather than lying over the garment. The sold-out
            scrim belongs to the picture, not to the caption. */}
        <span className="sf-card-picture">
          {product.image ? (
            <>
              <Image
                src={product.image.key}
                alt={product.image.alt}
                width={product.image.width}
                height={product.image.height}
                sizes={CARD_SIZES}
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
                  sizes={CARD_SIZES}
                  loading="lazy"
                  className="sf-card-image sf-card-image--hover"
                />
              ) : null}
            </>
          ) : (
            <span className="sf-card-placeholder" aria-hidden="true" />
          )}
          {product.isSoldOut ? <span className="sf-card-soldout">{copy.home.soldOut}</span> : null}
        </span>
        <span className="sf-card-info">
          <span className="sf-card-name">{product.name}</span>
          <span className="sf-card-price">
            {product.compareAt ? (
              <s className="sf-card-compare">{price(product.compareAt)}</s>
            ) : null}
            <span>{price(product.price)}</span>
          </span>
        </span>
      </span>
    </Link>
  )
}
