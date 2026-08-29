import type { Metadata } from "next"
import { ArchiveIndex } from "@/components/collections/ArchiveIndex"
import { RevealObserver } from "@/components/fx/RevealObserver"
import { copy } from "@/copy"
import { fetchCollections } from "@/lib/api"

export const metadata: Metadata = { title: "Collections" }

export default async function CollectionsIndexPage() {
  const { items } = await fetchCollections()
  return (
    <div className="sf-container sf-page">
      <header className="sf-archive-header">
        <h1 className="sf-page-title">{copy.collections.indexTitle}</h1>
        <p className="sf-archive-count">{copy.collections.recordCount(items.length + 1)}</p>
      </header>
      <RevealObserver>
        <ArchiveIndex items={items} />
      </RevealObserver>
    </div>
  )
}
