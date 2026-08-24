import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { copy } from "@/copy"
import { fetchCollections } from "@/lib/api"

export const metadata: Metadata = { title: "Collections" }

export default async function CollectionsIndexPage() {
  const { items } = await fetchCollections()
  return (
    <div className="sf-container sf-page">
      <h1 className="sf-page-title">{copy.collections.indexTitle}</h1>
      <ul className="sf-collection-list">
        <li>
          <Link href="/collections/all" className="sf-collection-card sf-collection-card--all">
            <span className="sf-collection-name">{copy.collections.all}</span>
          </Link>
        </li>
        {items.map((collection) => (
          <li key={collection.slug}>
            <Link href={`/collections/${collection.slug}`} className="sf-collection-card">
              {collection.heroKey ? (
                <Image
                  src={collection.heroKey}
                  alt=""
                  width={1200}
                  height={540}
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="sf-collection-image"
                />
              ) : null}
              <span className="sf-collection-name">{collection.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
