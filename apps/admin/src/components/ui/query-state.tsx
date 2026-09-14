import type { UseQueryResult } from "@tanstack/react-query"
import { RefreshCw, TriangleAlert } from "lucide-react"
import type { ReactNode } from "react"
import { copy } from "@/copy"
import { Button } from "./button"

/** Inline error with retry, for a query that failed (spec: every screen has error + retry). */
export function LoadError({ retry }: { retry: () => void }) {
  return (
    <div className="load-error" role="alert">
      <TriangleAlert aria-hidden="true" />
      <p>{copy.common.loadError}</p>
      <Button variant="outline" size="sm" onClick={retry}>
        <RefreshCw />
        {copy.common.retry}
      </Button>
    </div>
  )
}

/**
 * Renders the three states of a query in one place: a dimension-matched
 * skeleton while pending, the error panel with retry on failure, and the
 * children with narrowed data once resolved.
 */
export function QueryView<TData>({
  query,
  skeleton,
  children,
}: {
  query: UseQueryResult<TData>
  skeleton: ReactNode
  children: (data: TData) => ReactNode
}) {
  if (query.isPending) return <>{skeleton}</>
  if (query.isError) return <LoadError retry={() => query.refetch()} />
  return <>{children(query.data)}</>
}
