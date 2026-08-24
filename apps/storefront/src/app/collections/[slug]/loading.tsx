import { Skeleton } from "@arthen/ui"

export default function CollectionLoading() {
  return (
    <div className="sf-container sf-page" aria-busy="true">
      <Skeleton width="16rem" height="2.5rem" />
      <div className="sf-product-grid sf-product-grid--skeleton">
        {["a", "b", "c", "d", "e", "f", "g", "h"].map((key) => (
          <div key={key}>
            <Skeleton aspectRatio="4 / 5" radius="none" />
            <Skeleton width="70%" height="1rem" />
            <Skeleton width="40%" height="1rem" />
          </div>
        ))}
      </div>
    </div>
  )
}
