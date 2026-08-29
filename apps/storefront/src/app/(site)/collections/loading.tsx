import { Skeleton } from "@arthen/ui"

/** Dimension-matched archive rows: number, oversized name, meta line. */
export default function CollectionsIndexLoading() {
  return (
    <div className="sf-container sf-page" aria-busy="true">
      <Skeleton width="16rem" height="2.5rem" />
      <div className="sf-archive-list">
        {["a", "b", "c", "d"].map((key) => (
          <div key={key} className="sf-archive-row">
            <Skeleton width="2rem" height="1rem" />
            <Skeleton width="60%" height="4rem" />
          </div>
        ))}
      </div>
    </div>
  )
}
