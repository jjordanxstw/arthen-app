import { Button, IconExternal, IconLogout, Skeleton, Toaster } from "@arthen/ui"
import { Link, Outlet } from "@tanstack/react-router"
import { copy } from "@/copy"
import { signOut, useSession } from "@/lib/auth"
import { STOREFRONT_URL } from "@/lib/image"
import { CommandPalette } from "./CommandPalette"
import { LoginScreen } from "./Login"
import { TwoFactorEnroll } from "./TwoFactorEnroll"

const NAV: { to: string; label: string }[] = [
  { to: "/", label: copy.nav.dashboard },
  { to: "/orders", label: copy.nav.orders },
  { to: "/products", label: copy.nav.products },
  { to: "/collections", label: copy.nav.collections },
  { to: "/inventory", label: copy.nav.inventory },
  { to: "/homepage", label: copy.nav.homepage },
  { to: "/pages", label: copy.nav.pages },
  { to: "/faq", label: copy.nav.faq },
  { to: "/reviews", label: copy.nav.reviews },
  { to: "/settings", label: copy.nav.settings },
  { to: "/media", label: copy.nav.media },
  { to: "/waitlist", label: copy.nav.waitlist },
  { to: "/audit", label: copy.nav.audit },
]

export function Shell() {
  const session = useSession()

  // Skeleton only on the initial load. Every sign-in path re-fetches the
  // session, and the client flags that refetch as pending whenever there is
  // no session yet — which is exactly the state between the password step
  // and the TOTP step. Swapping to the skeleton there would unmount the login
  // screen and lose the "enter your code" step it had just moved to.
  if (session.isPending && !session.isRefetching) {
    return (
      <div className="adm-boot" aria-busy="true">
        <Skeleton width="18rem" height="2rem" />
        <Skeleton width="24rem" height="12rem" />
      </div>
    )
  }

  if (!session.data) return <LoginScreen />

  // Mirrors the API guard: in production every admin route needs TOTP.
  const twoFactorEnabled = (session.data.user as { twoFactorEnabled?: boolean }).twoFactorEnabled
  if (import.meta.env.PROD && !twoFactorEnabled) return <TwoFactorEnroll />

  return (
    <div className="adm-shell">
      <aside className="adm-sidebar">
        <p className="adm-logo">{copy.appName}</p>
        <nav className="adm-nav" aria-label={copy.appName}>
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="adm-nav-link"
              activeProps={{ className: "adm-nav-link adm-nav-link--active" }}
              activeOptions={{ exact: item.to === "/" }}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="adm-sidebar-footer">
          <a href={STOREFRONT_URL} target="_blank" rel="noreferrer" className="adm-nav-link">
            <IconExternal size={14} /> {copy.nav.viewStorefront}
          </a>
          <p className="adm-user">{session.data.user.email}</p>
          <Button variant="ghost" size="sm" onClick={() => signOut()}>
            <IconLogout size={14} /> {copy.nav.signOut}
          </Button>
        </div>
      </aside>
      <main className="adm-main">
        <Outlet />
      </main>
      <CommandPalette />
      <Toaster />
    </div>
  )
}

export { NAV }
