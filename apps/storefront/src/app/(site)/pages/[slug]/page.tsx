import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { WallLabel } from "@/components/chrome/WallLabel"
import { Markdown } from "@/components/shared/Markdown"
import { fetchPage } from "@/lib/api"

interface Props {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const page = await fetchPage(slug)
  // Thrown here (before streaming starts) so the response is a real 404.
  if (!page) notFound()
  return {
    title: page.seo.title ?? page.title,
    description: page.seo.description ?? undefined,
  }
}

/** About + every policy — rendered from the admin-edited pages table. */
export default async function ContentPage({ params }: Props) {
  const { slug } = await params
  const page = await fetchPage(slug)
  if (!page) notFound()
  return (
    <article className="sf-container sf-page sf-page--narrow" data-hook="content-page">
      <h1 className="sf-page-title sf-doc-title">{page.title}</h1>
      <Markdown source={page.body} />
    </article>
  )
}
