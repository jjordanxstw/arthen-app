import type { HTMLAttributes, ReactNode } from "react"
import { cn } from "./cn"

export interface CardProps extends HTMLAttributes<HTMLElement> {
  /** Removes the body padding — for tables that should run edge to edge. */
  flush?: boolean
}

/** A bordered panel. Renders a `<section>` so a `CardHeader` title labels it. */
export function Card({ flush, className, ...rest }: CardProps) {
  return <section className={cn("card", flush && "card--flush", className)} {...rest} />
}

export function CardHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={cn("card__header", className)}>
      <div className="card__heading">
        <h2 className="card__title">{title}</h2>
        {description ? <p className="card__desc">{description}</p> : null}
      </div>
      {actions ? <div className="card__actions">{actions}</div> : null}
    </header>
  )
}

export function CardContent({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("card__body", className)} {...rest} />
}

export function CardFooter({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("card__footer", className)} {...rest} />
}
