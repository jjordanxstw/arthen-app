import type { ProductCard as ProductCardDto } from "@arthen/contracts"
import { ProductCard } from "./ProductCard"

/** 2 cols mobile / 3 tablet / 4 desktop (spec §11.3). Cards carry specimen
 *  numbers and stagger in when a RevealObserver upstream arms the effect. */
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
          <ProductCard product={product} index={index} priority={index < priorityCount} />
        </li>
      ))}
    </ul>
  )
}
