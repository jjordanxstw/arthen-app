import { Link } from "@tanstack/react-router"
import { CircleQuestionMark } from "lucide-react"
import { copy } from "@/copy"
import { Button, EmptyState } from "./ui"

export function NotFound() {
  return (
    <div className="screen" data-hook="not-found">
      <EmptyState
        icon={<CircleQuestionMark />}
        title={copy.common.notFoundTitle}
        description={copy.common.notFoundBody}
        action={
          <Button asChild variant="secondary">
            <Link to="/">{copy.common.goHome}</Link>
          </Button>
        }
      />
    </div>
  )
}
