import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { Package, Settings, ShoppingBag, Store, Tag, Users } from "lucide-react"
import { useState } from "react"
import { copy } from "@/copy"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { api } from "@/lib/api"
import { NAV_ITEMS } from "@/nav"
import { productsQuery } from "@/queries"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  ConfirmDialog,
  toast,
} from "./ui"

interface OrderHit {
  id: string
  orderNumber: string
  email: string
}
interface CustomerHit {
  email: string
  name: string | null
  orders: number
}
interface DiscountHit {
  id: string
  code: string
  isActive: boolean
}

const SETTINGS_TABS = Object.keys(copy.settings.tabs) as (keyof typeof copy.settings.tabs)[]

/** Ctrl/⌘K: jump to any screen, record or setting, or act (spec §12.2). */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [query, setQuery] = useState("")
  const term = useDebouncedValue(query, 200)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [confirmShop, setConfirmShop] = useState(false)

  const orders = useQuery({
    queryKey: ["palette-orders", term],
    queryFn: () =>
      api.get<{ items: OrderHit[] }>(`/v1/admin/orders?q=${encodeURIComponent(term)}&pageSize=5`),
    enabled: open && term.length >= 2,
  })
  const customers = useQuery({
    queryKey: ["palette-customers", term],
    queryFn: () =>
      api.get<{ items: CustomerHit[] }>(
        `/v1/admin/customers?q=${encodeURIComponent(term)}&pageSize=5`,
      ),
    enabled: open && term.length >= 2,
  })
  const products = useQuery({ ...productsQuery, enabled: open })
  const discounts = useQuery({
    queryKey: ["discounts"],
    queryFn: () => api.get<{ items: DiscountHit[] }>("/v1/admin/discounts"),
    enabled: open,
  })
  const maintenance = useQuery({
    queryKey: ["maintenance"],
    queryFn: () => api.get<{ active: boolean }>("/v1/admin/maintenance"),
    enabled: open,
  })
  const shopOpen = maintenance.data ? !maintenance.data.active : null

  const toggleShop = useMutation({
    mutationFn: (active: boolean) => api.patch("/v1/admin/maintenance", { active }),
    onSuccess: (_r, active) => {
      toast(active ? copy.palette.shopClosed : copy.palette.shopOpened)
      queryClient.invalidateQueries({ queryKey: ["maintenance"] })
    },
    onError: (error: Error) => toast(error.message, "error"),
  })

  const close = () => {
    onOpenChange(false)
    setQuery("")
  }

  return (
    <>
      <CommandDialog open={open} onOpenChange={onOpenChange} label={copy.nav.palette}>
        <CommandInput
          value={query}
          onValueChange={setQuery}
          placeholder={copy.nav.paletteHint}
          autoFocus
        />
        <CommandList>
          <CommandEmpty>{copy.common.noResults}</CommandEmpty>
          <CommandGroup heading={copy.nav.screens}>
            {NAV_ITEMS.map((item) => (
              <CommandItem
                key={item.to}
                value={`screen ${item.label}`}
                icon={<item.icon />}
                onSelect={() => {
                  close()
                  navigate({ to: item.to })
                }}
              >
                {item.label}
              </CommandItem>
            ))}
          </CommandGroup>
          {shopOpen !== null ? (
            <CommandGroup heading={copy.palette.actions}>
              <CommandItem
                value={`action ${shopOpen ? copy.palette.closeShop : copy.palette.openShop}`}
                icon={<Store />}
                onSelect={() => {
                  close()
                  setConfirmShop(true)
                }}
              >
                {shopOpen ? copy.palette.closeShop : copy.palette.openShop}
              </CommandItem>
              <CommandItem
                value={`action ${copy.products.newProduct}`}
                icon={<Package />}
                onSelect={() => {
                  close()
                  navigate({ to: "/products/$productId", params: { productId: "new" } })
                }}
              >
                {copy.products.newProduct}
              </CommandItem>
            </CommandGroup>
          ) : null}
          <CommandGroup heading={copy.nav.settings}>
            {SETTINGS_TABS.map((tab) => (
              <CommandItem
                key={tab}
                value={`setting ${copy.settings.tabs[tab]}`}
                icon={<Settings />}
                onSelect={() => {
                  close()
                  navigate({ to: "/settings", search: { tab } })
                }}
              >
                {copy.settings.tabs[tab]}
              </CommandItem>
            ))}
          </CommandGroup>
          {(orders.data?.items.length ?? 0) > 0 ? (
            <CommandGroup heading={copy.nav.orders}>
              {orders.data?.items.map((order) => (
                <CommandItem
                  key={order.id}
                  value={`order ${order.orderNumber} ${order.email}`}
                  icon={<ShoppingBag />}
                  onSelect={() => {
                    close()
                    navigate({ to: "/orders", search: { page: 1, selected: order.id } })
                  }}
                >
                  <span className="mono">{order.orderNumber}</span> · {order.email}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {(customers.data?.items.length ?? 0) > 0 ? (
            <CommandGroup heading={copy.nav.customers}>
              {customers.data?.items.map((customer) => (
                <CommandItem
                  key={customer.email}
                  value={`customer ${customer.email} ${customer.name ?? ""}`}
                  icon={<Users />}
                  onSelect={() => {
                    close()
                    navigate({ to: "/customers/$email", params: { email: customer.email } })
                  }}
                >
                  {customer.email}
                  {customer.name ? ` · ${customer.name}` : ""}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {(discounts.data?.items.length ?? 0) > 0 ? (
            <CommandGroup heading={copy.nav.discounts}>
              {discounts.data?.items.map((discount) => (
                <CommandItem
                  key={discount.id}
                  value={`discount ${discount.code}`}
                  icon={<Tag />}
                  onSelect={() => {
                    close()
                    navigate({ to: "/discounts" })
                  }}
                >
                  <span className="mono">{discount.code}</span>
                  {discount.isActive ? "" : ` · ${copy.common.inactive}`}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {(products.data?.items.length ?? 0) > 0 ? (
            <CommandGroup heading={copy.nav.products}>
              {products.data?.items.map(({ product }) => (
                <CommandItem
                  key={product.id}
                  value={`product ${product.name}`}
                  icon={<Package />}
                  onSelect={() => {
                    close()
                    navigate({ to: "/products/$productId", params: { productId: product.id } })
                  }}
                >
                  {product.name}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
        </CommandList>
      </CommandDialog>
      <ConfirmDialog
        open={confirmShop}
        onOpenChange={setConfirmShop}
        title={shopOpen ? copy.palette.closeShop : copy.palette.openShop}
        description={shopOpen ? copy.palette.closeShopBody : copy.palette.openShopBody}
        confirmLabel={copy.common.confirm}
        tone={shopOpen ? "danger" : "primary"}
        onConfirm={() => toggleShop.mutateAsync(Boolean(shopOpen))}
      />
    </>
  )
}
