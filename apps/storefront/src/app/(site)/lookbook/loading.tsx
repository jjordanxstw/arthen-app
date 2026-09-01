import { Skeleton } from "@arthen/ui"

/** The split's shape: one held frame, and the grid it is chosen from. */
export default function LookbookLoading() {
  return (
    <div className="sf-container sf-page sf-lookbook" aria-busy="true">
      <div className="sf-lookbook-split">
        <div className="sf-lookbook-stage">
          <Skeleton aspectRatio="4 / 5" width="100%" radius="none" />
        </div>
        <aside className="sf-lookbook-aside">
          <ul className="sf-lookbook-list">
            {["a", "b", "c", "d", "e", "f"].map((key) => (
              <li key={key}>
                <Skeleton aspectRatio="4 / 5" width="100%" radius="none" />
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  )
}
