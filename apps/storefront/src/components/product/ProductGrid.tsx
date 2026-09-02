import type { ProductCard as ProductCardDto } from "@arthen/contracts"
import { ProductCard } from "./ProductCard"

/** 2 cols on a phone, 4 everywhere else, cells a hairline apart. Cards
 *  stagger in when a RevealObserver upstream arms the effect. */
export function ProductGrid({
  products,
  priorityCount = 0,
}: {
  products: ProductCardDto[]
  priorityCount?: number
}) {
  return (
    <ul className="sf-product-grid" data-hook="product-grid" data-reveal-stagger>
      {products.map((product, index) => (
        <li key={product.slug}>
          <ProductCard product={product} priority={index < priorityCount} />
        </li>
      ))}
    </ul>
  )
}
