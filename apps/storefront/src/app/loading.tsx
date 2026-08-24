import { Skeleton } from "@arthen/ui"

/** Home skeleton: hero block + a 4-card grid matching final dimensions. */
export default function HomeLoading() {
  return (
    <div className="sf-home" aria-busy="true">
      <Skeleton height="80vh" radius="none" />
      <div className="sf-section sf-container">
        <Skeleton width="12rem" height="2rem" />
        <div className="sf-product-grid sf-product-grid--skeleton">
          {["a", "b", "c", "d"].map((key) => (
            <div key={key}>
              <Skeleton aspectRatio="4 / 5" radius="none" />
              <Skeleton width="70%" height="1rem" />
              <Skeleton width="40%" height="1rem" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
