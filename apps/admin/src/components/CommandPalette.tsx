import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { Command } from "cmdk"
import { useEffect, useState } from "react"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { NAV } from "./Shell"

interface OrderHit {
  id: string
  orderNumber: string
  email: string
}
interface ProductHit {
  product: { id: string; name: string }
}

/** ⌘K / Ctrl+K: jump to any screen, order, or product (spec §12.2). */
export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const navigate = useNavigate()

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setOpen((current) => !current)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const orders = useQuery({
    queryKey: ["palette-orders", query],
    queryFn: () =>
      api.get<{ items: OrderHit[] }>(`/v1/admin/orders?q=${encodeURIComponent(query)}&pageSize=5`),
    enabled: open && query.length >= 2,
  })
  const products = useQuery({
    queryKey: ["palette-products"],
    queryFn: () => api.get<{ items: ProductHit[] }>("/v1/admin/products"),
    enabled: open,
  })

  const go = (to: string, search?: Record<string, unknown>) => {
    setOpen(false)
    setQuery("")
    navigate({ to, search: search as never })
  }

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label={copy.nav.palette}
      className="adm-palette"
    >
      <Command.Input
        value={query}
        onValueChange={setQuery}
        placeholder={copy.nav.palette}
        className="adm-palette-input"
      />
      <Command.List className="adm-palette-list">
        <Command.Empty className="adm-palette-empty">{copy.common.emptyTable}</Command.Empty>
        <Command.Group heading="Screens">
          {NAV.map((item) => (
            <Command.Item key={item.to} onSelect={() => go(item.to)} value={`screen ${item.label}`}>
              {item.label}
            </Command.Item>
          ))}
        </Command.Group>
        {(orders.data?.items.length ?? 0) > 0 ? (
          <Command.Group heading={copy.nav.orders}>
            {orders.data?.items.map((order) => (
              <Command.Item
                key={order.id}
                value={`order ${order.orderNumber} ${order.email}`}
                onSelect={() => go("/orders", { page: 1, selected: order.id })}
              >
                {order.orderNumber} — {order.email}
              </Command.Item>
            ))}
          </Command.Group>
        ) : null}
        {(products.data?.items.length ?? 0) > 0 ? (
          <Command.Group heading={copy.nav.products}>
            {products.data?.items.map(({ product }) => (
              <Command.Item
                key={product.id}
                value={`product ${product.name}`}
                onSelect={() => go(`/products/${product.id}`)}
              >
                {product.name}
              </Command.Item>
            ))}
          </Command.Group>
        ) : null}
      </Command.List>
    </Command.Dialog>
  )
}
