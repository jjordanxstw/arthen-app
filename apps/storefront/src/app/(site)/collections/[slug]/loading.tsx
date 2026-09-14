import { Skeleton } from "@arthen/ui"

export default function CollectionLoading() {
  return (
    <div className="sf-collection-page" aria-busy="true">
      {/* The band keeps its height while the shop bar is still coming, so the
          sheet does not jump down by 3rem the moment it arrives. */}
      <div className="sf-shopbar-dock">
        <div className="sf-shopbar" />
      </div>
      <div className="sf-frame">
        <div className="sf-product-grid sf-product-grid--skeleton">
          {["a", "b", "c", "d", "e", "f", "g", "h"].map((key) => (
            <div key={key}>
              <Skeleton height="100%" radius="none" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
