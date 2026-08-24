import { Skeleton, SkeletonText } from "@arthen/ui"

export default function PageLoading() {
  return (
    <div className="sf-container sf-page sf-page--narrow" aria-busy="true">
      <Skeleton width="18rem" height="2.5rem" />
      <SkeletonText lines={8} />
    </div>
  )
}
