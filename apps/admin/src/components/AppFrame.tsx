import { useQuery } from "@tanstack/react-query"
import { Link, useRouterState } from "@tanstack/react-router"
import {
  Check,
  ChevronRight,
  ExternalLink,
  LogOut,
  type LucideIcon,
  Monitor,
  Moon,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Rows3,
  Rows4,
  Search,
  Sun,
} from "lucide-react"
import { type ReactNode, useEffect, useState } from "react"
import { copy } from "@/copy"
import { useHotkey } from "@/hooks/use-hotkey"
import { useStoredState } from "@/hooks/use-stored-state"
import { UnsavedChangesDialog } from "@/hooks/use-unsaved-changes"
import { signOut } from "@/lib/auth"
import { STOREFRONT_URL } from "@/lib/image"
import { NAV_GROUPS, navItemFor } from "@/nav"
import { statsQuery } from "@/queries"
import { CommandPalette } from "./CommandPalette"
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Kbd,
  SheetContent,
  type Theme,
  Tooltip,
  useTheme,
} from "./ui"

type SidebarState = "open" | "collapsed"
const isSidebarState = (value: string): value is SidebarState =>
  value === "open" || value === "collapsed"

/** Sidebar + topbar around every signed-in screen. */
export function AppFrame({ email, children }: { email: string; children: ReactNode }) {
  const [sidebar, setSidebar] = useStoredState<SidebarState>(
    "arthen-admin-sidebar",
    "open",
    isSidebarState,
  )
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [density, setDensity] = useStoredState<Density>(
    "arthen-admin-density",
    "comfortable",
    isDensity,
  )
  useEffect(() => {
    document.documentElement.setAttribute("data-density", density)
  }, [density])
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const stats = useQuery(statsQuery)
  const pendingSlips = stats.data?.proofsPending ?? 0
  const collapsed = sidebar === "collapsed"
  const here = navItemFor(pathname)

  useHotkey("k", () => setPaletteOpen((open) => !open), { mod: true })

  return (
    <div className="shell" data-collapsed={collapsed || undefined}>
      <aside className="sidebar">
        <SidebarNav collapsed={collapsed} pendingSlips={pendingSlips} />
        <div className="sidebar__footer">
          <Tooltip content={collapsed ? copy.nav.expand : copy.nav.collapse} side="right">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={collapsed ? copy.nav.expand : copy.nav.collapse}
              aria-pressed={collapsed}
              onClick={() => setSidebar(collapsed ? "open" : "collapsed")}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
          </Tooltip>
        </div>
      </aside>

      <Dialog open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent
          side="left"
          size="sm"
          title={copy.nav.primary}
          hideTitle
          className="sheet--nav"
        >
          <SidebarNav
            collapsed={false}
            pendingSlips={pendingSlips}
            onNavigate={() => setMobileNavOpen(false)}
          />
        </SheetContent>
      </Dialog>

      <div className="main">
        <header className="topbar">
          <Button
            className="topbar__menu"
            variant="ghost"
            size="icon-sm"
            aria-label={copy.nav.openMenu}
            onClick={() => setMobileNavOpen(true)}
          >
            <PanelLeft />
          </Button>
          <nav className="topbar__crumbs" aria-label={copy.nav.breadcrumb}>
            {here ? (
              <>
                <span>{here.group.label}</span>
                <ChevronRight className="topbar__crumb-sep" aria-hidden="true" />
              </>
            ) : null}
            <span className="topbar__crumb--current" aria-current="page">
              {here?.item.label ?? copy.appName}
            </span>
          </nav>
          <div className="topbar__spacer" />
          <button type="button" className="topbar__search" onClick={() => setPaletteOpen(true)}>
            <Search aria-hidden="true" />
            <span className="topbar__search-text">{copy.nav.search}</span>
            <Kbd>Ctrl</Kbd>
            <Kbd>K</Kbd>
          </button>
          <div className="topbar__actions">
            <Tooltip content={copy.nav.viewStorefront}>
              <Button asChild variant="ghost" size="icon-sm">
                <a
                  href={STOREFRONT_URL}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={copy.nav.viewStorefront}
                >
                  <ExternalLink />
                </a>
              </Button>
            </Tooltip>
            <UserMenu email={email} density={density} setDensity={setDensity} />
          </div>
        </header>
        <main className="page">{children}</main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <UnsavedChangesDialog />
    </div>
  )
}

function SidebarNav({
  collapsed,
  pendingSlips,
  onNavigate,
}: {
  collapsed: boolean
  pendingSlips: number
  onNavigate?: () => void
}) {
  return (
    <>
      <Link to="/" className="sidebar__brand" onClick={onNavigate} aria-label={copy.appName}>
        <img
          className="brand-logo sidebar__name sidebar__wordmark"
          src="/logos/arthen-wordmark.png"
          alt=""
          width={509}
          height={91}
          decoding="async"
        />
      </Link>
      <nav className="sidebar__nav" aria-label={copy.nav.primary}>
        {NAV_GROUPS.map((group) => (
          <div className="nav-group" key={group.id}>
            <p className="nav-group__label">{group.label}</p>
            {group.items.map((item) => {
              const count = item.to === "/orders" ? pendingSlips : 0
              const link = (
                <Link
                  key={item.to}
                  to={item.to}
                  className="nav-link"
                  activeOptions={{ exact: item.to === "/" }}
                  data-count={count > 0 ? count : undefined}
                  onClick={onNavigate}
                >
                  <item.icon aria-hidden="true" />
                  <span className="nav-link__label">{item.label}</span>
                  {count > 0 ? <Badge tone="warn">{count}</Badge> : null}
                </Link>
              )
              return collapsed ? (
                <Tooltip key={item.to} content={item.label} side="right">
                  {link}
                </Tooltip>
              ) : (
                <span key={item.to} className="nav-group__item">
                  {link}
                </span>
              )
            })}
          </div>
        ))}
      </nav>
    </>
  )
}

const THEME_OPTIONS: { value: Theme; label: string; icon: LucideIcon }[] = [
  { value: "light", label: copy.theme.light, icon: Sun },
  { value: "dark", label: copy.theme.dark, icon: Moon },
  { value: "system", label: copy.theme.system, icon: Monitor },
]

type Density = "comfortable" | "compact"
const DENSITIES: readonly Density[] = ["comfortable", "compact"]
const isDensity = (value: string): value is Density =>
  (DENSITIES as readonly string[]).includes(value)
const DENSITY_OPTIONS: { value: Density; label: string; icon: LucideIcon }[] = [
  { value: "comfortable", label: copy.density.comfortable, icon: Rows3 },
  { value: "compact", label: copy.density.compact, icon: Rows4 },
]

function UserMenu({
  email,
  density,
  setDensity,
}: {
  email: string
  density: Density
  setDensity: (next: Density) => void
}) {
  const { theme, setTheme } = useTheme()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="user-menu__trigger" aria-label={copy.nav.account}>
          <Avatar name={email} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <div className="menu__account">
          <span className="menu__account-name">{copy.nav.account}</span>
          <span className="menu__account-email">{email}</span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{copy.nav.theme}</DropdownMenuLabel>
        {THEME_OPTIONS.map((option) => (
          <DropdownMenuItem
            key={option.value}
            icon={<option.icon />}
            onSelect={() => setTheme(option.value)}
            aria-checked={theme === option.value}
            role="menuitemradio"
          >
            {option.label}
            {theme === option.value ? <Check className="menu__check" aria-hidden="true" /> : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{copy.nav.density}</DropdownMenuLabel>
        {DENSITY_OPTIONS.map((option) => (
          <DropdownMenuItem
            key={option.value}
            icon={<option.icon />}
            onSelect={() => setDensity(option.value)}
            aria-checked={density === option.value}
            role="menuitemradio"
          >
            {option.label}
            {density === option.value ? <Check className="menu__check" aria-hidden="true" /> : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          icon={<ExternalLink />}
          onSelect={() => window.open(STOREFRONT_URL, "_blank", "noreferrer")}
        >
          {copy.nav.viewStorefront}
        </DropdownMenuItem>
        <DropdownMenuItem icon={<LogOut />} onSelect={() => signOut()}>
          {copy.nav.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
