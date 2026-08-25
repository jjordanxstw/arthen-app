import { Skeleton } from "@arthen/ui"

/** Dimension-matched: full-width frames, same 4/5 ratio as product media. */
export default function LookbookLoading() {
  return (
    <div className="sf-lookbook-seq" aria-busy="true">
      <Skeleton aspectRatio="4 / 5" width="100%" />
      <Skeleton aspectRatio="4 / 5" width="100%" />
    </div>
  )
}
