"use client"

import * as React from "react"

type ViewTransitionComponent = React.ComponentType<{ children: React.ReactNode }>

// Next 16's viewTransition flag ships React's experimental <ViewTransition>.
// Feature-detect so the app keeps working if the export moves.
const ViewTransition = (React as unknown as { unstable_ViewTransition?: ViewTransitionComponent })
  .unstable_ViewTransition

export function PageTransition({ children }: { children: React.ReactNode }) {
  if (ViewTransition) return <ViewTransition>{children}</ViewTransition>
  return <>{children}</>
}
