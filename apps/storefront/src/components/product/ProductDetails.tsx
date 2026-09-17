import type { ProductDetail } from "@arthen/contracts"
import { Accordion } from "@arthen/ui"
import { Markdown } from "@/components/shared/Markdown"
import { copy } from "@/copy"

/**
 * Everything about the garment that is read rather than acted on.
 *
 * It used to sit at the foot of the buy column, which made that column taller
 * than the glass and gave it a scrollbar of its own — two scrollbars side by
 * side, and no way to tell which one a wheel was about to move. Read matter
 * belongs under the pictures it describes; the column beside them keeps only
 * what a buyer touches, and therefore fits.
 *
 * It follows the buy box in the source so a phone, which stacks all three,
 * still meets the price and the button before the prose. The desktop grid
 * lifts it back under the gallery (see .sf-product-details in app.css).
 */
export function ProductDetails({ product }: { product: ProductDetail }) {
  return (
    <Accordion
      className="sf-product-details"
      items={[
        {
          id: "description",
          title: copy.product.accordionDescription,
          content: <Markdown source={product.description} className="sf-prose sf-prose--sm" />,
        },
        ...(product.material || product.careInstructions
          ? [
              {
                id: "materials",
                title: copy.product.accordionMaterials,
                content: (
                  <div className="sf-prose sf-prose--sm">
                    {product.material ? <p>{product.material}</p> : null}
                    {product.careInstructions ? <p>{product.careInstructions}</p> : null}
                  </div>
                ),
              },
            ]
          : []),
        ...(product.sizeChart
          ? [
              {
                id: "size-guide",
                title: copy.product.accordionSizeGuide,
                content: <p>{product.sizeChart.note ?? copy.product.sizeChartTitle}</p>,
              },
            ]
          : []),
        {
          id: "shipping",
          title: copy.product.accordionShipping,
          content: <p>{copy.product.shippingBlurb}</p>,
        },
      ]}
    />
  )
}
