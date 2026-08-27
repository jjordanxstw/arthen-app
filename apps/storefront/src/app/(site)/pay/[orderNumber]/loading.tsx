import { Skeleton } from "@arthen/ui"

export default function PayLoading() {
  return (
    <div className="sf-container sf-page" aria-busy="true">
      <Skeleton width="20rem" height="2.5rem" />
      <div className="sf-pay-layout">
        <Skeleton width="17.5rem" height="17.5rem" />
        <Skeleton height="12rem" />
      </div>
    </div>
  )
}
