import { Skeleton, SkeletonText } from "@arthen/ui"

export default function ProductLoading() {
  return (
    <div className="sf-container sf-product-layout" aria-busy="true">
      <div className="sf-gallery">
        <Skeleton aspectRatio="4 / 5" radius="none" />
      </div>
      <div className="sf-buybox">
        <Skeleton width="70%" height="2rem" />
        <Skeleton width="45%" height="1.25rem" />
        <Skeleton width="30%" height="1.5rem" />
        <div className="sf-sizes-row">
          {["s", "m", "l", "xl", "xxl"].map((key) => (
            <Skeleton key={key} width="3.5rem" height="2.75rem" />
          ))}
        </div>
        <Skeleton height="2.75rem" />
        <SkeletonText lines={3} />
      </div>
    </div>
  )
}
