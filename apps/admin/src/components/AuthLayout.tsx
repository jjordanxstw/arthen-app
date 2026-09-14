import type { ReactNode } from "react"
import { copy } from "@/copy"

/** Centered card for the signed-out screens (login, the 2FA gate). */
export function AuthLayout({
  title,
  intro,
  children,
  footer,
  hook,
}: {
  title: string
  intro?: string
  children: ReactNode
  footer?: ReactNode
  hook: string
}) {
  return (
    <div className="auth" data-hook={hook}>
      <div className="auth__card">
        <div className="auth__brand">
          <span className="sidebar__mark" aria-hidden="true">
            {copy.brandShort}
          </span>
          <span className="sidebar__name">{copy.appName}</span>
        </div>
        <div className="stack">
          <h1 className="auth__title">{title}</h1>
          {intro ? <p className="auth__intro">{intro}</p> : null}
        </div>
        {children}
        {footer ? <div className="auth__foot">{footer}</div> : null}
      </div>
    </div>
  )
}
