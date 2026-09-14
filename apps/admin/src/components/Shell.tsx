import { Outlet } from "@tanstack/react-router"
import { copy } from "@/copy"
import { useSession } from "@/lib/auth"
import { AppFrame } from "./AppFrame"
import { LoginScreen } from "./Login"
import { TwoFactorEnroll } from "./TwoFactorEnroll"
import { Skeleton } from "./ui"

/** Root route: decides between boot, login, the 2FA gate and the app frame. */
export function Shell() {
  const session = useSession()

  // Skeleton only on the initial load. Every sign-in path re-fetches the
  // session, and the client flags that refetch as pending whenever there is
  // no session yet — which is exactly the state between the password step
  // and the TOTP step. Swapping to the skeleton there would unmount the login
  // screen and lose the "enter your code" step it had just moved to.
  if (session.isPending && !session.isRefetching) {
    return (
      <div className="boot" role="status" aria-busy="true" aria-label={copy.common.loading}>
        <Skeleton width="18rem" height="2rem" />
        <Skeleton width="24rem" height="12rem" />
      </div>
    )
  }

  if (!session.data) return <LoginScreen />

  // Mirrors the API guard: in production every admin route needs TOTP.
  const user = session.data.user as { email: string; twoFactorEnabled?: boolean }
  if (import.meta.env.PROD && !user.twoFactorEnabled) return <TwoFactorEnroll />

  return (
    <AppFrame email={user.email}>
      <Outlet />
    </AppFrame>
  )
}
