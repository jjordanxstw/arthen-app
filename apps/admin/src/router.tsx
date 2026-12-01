import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
} from "@tanstack/react-router"
import { z } from "zod"
import { NotFound } from "./components/NotFound"
import { Shell } from "./components/Shell"
import { Skeleton } from "./components/ui"

const rootRoute = createRootRoute({ component: Shell, notFoundComponent: NotFound })

/** Shown only when a screen's chunk takes longer than `defaultPendingMs` to arrive. */
function ScreenPending() {
  return (
    <div className="screen" aria-busy="true">
      <Skeleton width="20rem" height="2rem" />
      <Skeleton height="24rem" />
    </div>
  )
}

export const ordersSearchSchema = z.object({
  status: z.string().optional(),
  q: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  page: z.number().int().min(1).default(1),
  selected: z.string().optional(),
})
export type OrdersSearch = z.infer<typeof ordersSearchSchema>

// Every screen is its own chunk, so the shell arrives first and editors that
// pull in heavier code (markdown, QR, drag-and-drop) load only when opened.
const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: lazyRouteComponent(() => import("./screens/dashboard"), "DashboardScreen"),
})
const analyticsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/analytics",
  component: lazyRouteComponent(() => import("./screens/analytics"), "AnalyticsScreen"),
})
const ordersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/orders",
  component: lazyRouteComponent(() => import("./screens/orders"), "OrdersScreen"),
  validateSearch: ordersSearchSchema,
})
const paymentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/payments",
  component: lazyRouteComponent(() => import("./screens/payments"), "PaymentsScreen"),
})
const customersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/customers",
  component: lazyRouteComponent(() => import("./screens/customers"), "CustomersScreen"),
})
const customerDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/customers/$email",
  component: lazyRouteComponent(() => import("./screens/customers"), "CustomerDetailScreen"),
})
const discountsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/discounts",
  component: lazyRouteComponent(() => import("./screens/discounts"), "DiscountsScreen"),
})
const ordersPrintRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/orders/print",
  component: lazyRouteComponent(() => import("./screens/print"), "PrintScreen"),
  validateSearch: z.object({ ids: z.string().default("") }),
})
const staffRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/staff",
  component: lazyRouteComponent(() => import("./screens/staff"), "StaffScreen"),
})
const productsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/products",
  component: lazyRouteComponent(() => import("./screens/products"), "ProductsScreen"),
})
const productEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/products/$productId",
  component: lazyRouteComponent(() => import("./screens/product-editor"), "ProductEditorScreen"),
})
const collectionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/collections",
  component: lazyRouteComponent(() => import("./screens/collections"), "CollectionsScreen"),
})
const inventoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/inventory",
  component: lazyRouteComponent(() => import("./screens/inventory"), "InventoryScreen"),
})
const pagesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/pages",
  component: lazyRouteComponent(() => import("./screens/pages"), "PagesScreen"),
})
const faqRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/faq",
  component: lazyRouteComponent(() => import("./screens/faq"), "FaqScreen"),
})
const reviewsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reviews",
  component: lazyRouteComponent(() => import("./screens/reviews"), "ReviewsScreen"),
})
const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  validateSearch: z.object({ tab: z.string().optional() }),
  component: lazyRouteComponent(() => import("./screens/settings"), "SettingsScreen"),
})
const mediaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/media",
  component: lazyRouteComponent(() => import("./screens/media"), "MediaScreen"),
})
const subscribersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/subscribers",
  component: lazyRouteComponent(() => import("./screens/subscribers"), "SubscribersScreen"),
})
const auditRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/audit",
  component: lazyRouteComponent(() => import("./screens/audit"), "AuditScreen"),
})

const routeTree = rootRoute.addChildren([
  dashboardRoute,
  analyticsRoute,
  ordersRoute,
  ordersPrintRoute,
  paymentsRoute,
  customersRoute,
  customerDetailRoute,
  discountsRoute,
  productsRoute,
  productEditorRoute,
  collectionsRoute,
  inventoryRoute,
  pagesRoute,
  faqRoute,
  reviewsRoute,
  settingsRoute,
  staffRoute,
  mediaRoute,
  subscribersRoute,
  auditRoute,
])

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  defaultPendingComponent: ScreenPending,
  defaultPendingMs: 300,
})

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}
