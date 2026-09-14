import type { LinkProps } from "@tanstack/react-router"
import {
  Boxes,
  CircleQuestionMark,
  FileText,
  House,
  Images,
  Layers,
  LayoutDashboard,
  type LucideIcon,
  Package,
  ScrollText,
  Settings,
  ShoppingBag,
  Star,
  Users,
} from "lucide-react"
import { copy } from "@/copy"

/** Registered route paths that need no params — the ones a nav entry can point at. */
export type RoutePath = Exclude<NonNullable<LinkProps["to"]>, `${string}$${string}`>

export interface NavItem {
  to: RoutePath
  label: string
  icon: LucideIcon
}

export interface NavGroup {
  id: string
  label: string
  items: NavItem[]
}

/** The sidebar, grouped by what an operator is doing — also feeds the command palette. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: "overview",
    label: copy.nav.groups.overview,
    items: [{ to: "/", label: copy.nav.dashboard, icon: LayoutDashboard }],
  },
  {
    id: "sales",
    label: copy.nav.groups.sales,
    items: [
      { to: "/orders", label: copy.nav.orders, icon: ShoppingBag },
      { to: "/waitlist", label: copy.nav.waitlist, icon: Users },
    ],
  },
  {
    id: "catalog",
    label: copy.nav.groups.catalog,
    items: [
      { to: "/products", label: copy.nav.products, icon: Package },
      { to: "/collections", label: copy.nav.collections, icon: Layers },
      { to: "/inventory", label: copy.nav.inventory, icon: Boxes },
      { to: "/media", label: copy.nav.media, icon: Images },
    ],
  },
  {
    id: "content",
    label: copy.nav.groups.content,
    items: [
      { to: "/homepage", label: copy.nav.homepage, icon: House },
      { to: "/pages", label: copy.nav.pages, icon: FileText },
      { to: "/faq", label: copy.nav.faq, icon: CircleQuestionMark },
      { to: "/reviews", label: copy.nav.reviews, icon: Star },
    ],
  },
  {
    id: "system",
    label: copy.nav.groups.system,
    items: [
      { to: "/settings", label: copy.nav.settings, icon: Settings },
      { to: "/audit", label: copy.nav.audit, icon: ScrollText },
    ],
  },
]

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items)

/** The nav entry a pathname belongs to (`/products/abc` → Products). */
export function navItemFor(pathname: string): { group: NavGroup; item: NavItem } | null {
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      const match = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to)
      if (match) return { group, item }
    }
  }
  return null
}
