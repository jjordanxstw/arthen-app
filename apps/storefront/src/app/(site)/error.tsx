"use client"

import { ErrorState } from "@/components/shared/states"

export default function RootError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="sf-container sf-page">
      <ErrorState retry={reset} />
    </div>
  )
}
