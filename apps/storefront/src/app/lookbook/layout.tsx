import { IconChevronLeft } from "@arthen/ui"
import Link from "next/link"
import type { ReactNode } from "react"
import { GrainOverlay } from "@/components/fx/GrainOverlay"
import { SmoothScroll } from "@/components/fx/SmoothScroll"
import { PageTransition } from "@/components/PageTransition"
import { copy } from "@/copy"

/** Chrome-free: no header, no footer — just the sequence and a way back. */
export default function LookbookLayout({ children }: { children: ReactNode }) {
  return (
    <main className="sf-lookbook" data-hook="lookbook">
      <Link href="/" className="sf-lookbook-back">
        <IconChevronLeft size={14} />
        {copy.lookbook.back}
      </Link>
      <PageTransition>{children}</PageTransition>
      <SmoothScroll />
      <GrainOverlay />
    </main>
  )
}
