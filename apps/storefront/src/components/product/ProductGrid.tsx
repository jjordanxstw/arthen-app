import type { ProductCard as ProductCardDto } from "@arthen/contracts"
import { GridHighlight } from "../fx/GridHighlight"
import { ProductCard } from "./ProductCard"

/** 2 cols mobile / 3 tablet / 4 desktop (spec §11.3). */
export function ProductGrid({
  products,
  priorityCount = 0,
}: {
  products: ProductCardDto[]
  priorityCount?: number
}) {
  return (
    <GridHighlight>
      <ul className="sf-product-grid" data-hook="product-grid">
        {products.map((product, index) => (
          <li key={product.slug}>
            <ProductCard product={product} priority={index < priorityCount} />
          </li>
        ))}
      </ul>
    </GridHighlight>
  )
}
