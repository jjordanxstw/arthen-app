import { ArrowLeft } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "./cn"

/** The one `<h1>` on every screen, with its description and primary actions. */
export function PageHeader({
  title,
  description,
  actions,
  back,
  meta,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  /** A link element (router `Link`) rendered as a back affordance above the title. */
  back?: ReactNode
  /** Small status shown inline after the title (badges, "unsaved" hints). */
  meta?: ReactNode
  className?: string
}) {
  return (
    <header className={cn("page-header", className)}>
      <div className="page-header__text">
        {back ? (
          <span className="page-header__back">
            <ArrowLeft aria-hidden="true" />
            {back}
          </span>
        ) : null}
        <div className="page-header__row">
          <h1 className="page-header__title">{title}</h1>
          {meta}
        </div>
        {description ? <p className="page-header__desc">{description}</p> : null}
      </div>
      {actions ? <div className="page-header__actions">{actions}</div> : null}
    </header>
  )
}
