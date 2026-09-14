import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { Package, ShoppingBag } from "lucide-react"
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
} from "./ui"

interface OrderHit {
  id: string
  orderNumber: string
  email: string
}

/** Ctrl/⌘K: jump to any screen, order, or product (spec §12.2). */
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

  const orders = useQuery({
    queryKey: ["palette-orders", term],
    queryFn: () =>
      api.get<{ items: OrderHit[] }>(`/v1/admin/orders?q=${encodeURIComponent(term)}&pageSize=5`),
    enabled: open && term.length >= 2,
  })
  const products = useQuery({ ...productsQuery, enabled: open })

  const close = () => {
    onOpenChange(false)
    setQuery("")
  }

  return (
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
  )
}
