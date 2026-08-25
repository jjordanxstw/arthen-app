import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router"
import { z } from "zod"
import { Shell } from "./components/Shell"
import { AuditScreen } from "./screens/audit"
import { CollectionsScreen } from "./screens/collections"
import { DashboardScreen } from "./screens/dashboard"
import { FaqScreen } from "./screens/faq"
import { HomepageScreen } from "./screens/homepage"
import { InventoryScreen } from "./screens/inventory"
import { MediaScreen } from "./screens/media"
import { OrdersScreen } from "./screens/orders"
import { PagesScreen } from "./screens/pages"
import { ProductEditorScreen } from "./screens/product-editor"
import { ProductsScreen } from "./screens/products"
import { ReviewsScreen } from "./screens/reviews"
import { SettingsScreen } from "./screens/settings"
import { WaitlistScreen } from "./screens/waitlist"

const rootRoute = createRootRoute({ component: Shell })

const route = <TPath extends string>(
  path: TPath,
  component: () => React.ReactElement,
  validateSearch?: (search: Record<string, unknown>) => Record<string, unknown>,
) =>
  createRoute({
    getParentRoute: () => rootRoute,
    path,
    component,
    ...(validateSearch ? { validateSearch } : {}),
  })

export const ordersSearchSchema = z.object({
  status: z.string().optional(),
  q: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  page: z.number().int().min(1).default(1),
  selected: z.string().optional(),
})
export type OrdersSearch = z.infer<typeof ordersSearchSchema>

const dashboardRoute = route("/", DashboardScreen)
const ordersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/orders",
  component: OrdersScreen,
  validateSearch: (search) => ordersSearchSchema.parse(search),
})
const productsRoute = route("/products", ProductsScreen)
const productEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/products/$productId",
  component: ProductEditorScreen,
})
const collectionsRoute = route("/collections", CollectionsScreen)
const inventoryRoute = route("/inventory", InventoryScreen)
const homepageRoute = route("/homepage", HomepageScreen)
const pagesRoute = route("/pages", PagesScreen)
const faqRoute = route("/faq", FaqScreen)
const reviewsRoute = route("/reviews", ReviewsScreen)
const settingsRoute = route("/settings", SettingsScreen)
const mediaRoute = route("/media", MediaScreen)
const waitlistRoute = route("/waitlist", WaitlistScreen)
const auditRoute = route("/audit", AuditScreen)

const routeTree = rootRoute.addChildren([
  dashboardRoute,
  ordersRoute,
  productsRoute,
  productEditorRoute,
  collectionsRoute,
  inventoryRoute,
  homepageRoute,
  pagesRoute,
  faqRoute,
  reviewsRoute,
  settingsRoute,
  mediaRoute,
  waitlistRoute,
  auditRoute,
])

export const router = createRouter({ routeTree, defaultPreload: "intent" })

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}
