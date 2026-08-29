"use client"

import type { Money } from "@arthen/core"
import type { ReactNode } from "react"
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"

export interface CartItem {
  variantId: string
  productSlug: string
  productName: string
  size: string
  color: string | null
  unitPrice: Money
  imageKey: string | null
  imageAlt: string
  qty: number
}

interface CartState {
  items: CartItem[]
  count: number
  subtotalMinor: number
  currency: string
  hydrated: boolean
  isOpen: boolean
  addItem: (item: CartItem) => void
  setQty: (variantId: string, qty: number) => void
  removeItem: (variantId: string) => void
  clear: () => void
  openDrawer: () => void
  closeDrawer: () => void
}

const CartContext = createContext<CartState | null>(null)
const STORAGE_KEY = "arthen.cart.v1"
const MAX_QTY = 10

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  const [hydrated, setHydrated] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as CartItem[]
        // Valid JSON that is not an array is still corrupt storage.
        if (Array.isArray(parsed)) setItems(parsed)
      }
    } catch {
      // corrupt storage — start clean
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      // storage full/blocked — cart still works in memory
    }
  }, [items, hydrated])

  const addItem = useCallback((item: CartItem) => {
    setItems((current) => {
      const existing = current.find((i) => i.variantId === item.variantId)
      if (existing) {
        return current.map((i) =>
          i.variantId === item.variantId ? { ...i, qty: Math.min(i.qty + item.qty, MAX_QTY) } : i,
        )
      }
      return [...current, item]
    })
    setIsOpen(true)
  }, [])

  const setQty = useCallback((variantId: string, qty: number) => {
    setItems((current) =>
      qty <= 0
        ? current.filter((i) => i.variantId !== variantId)
        : current.map((i) =>
            i.variantId === variantId ? { ...i, qty: Math.min(qty, MAX_QTY) } : i,
          ),
    )
  }, [])

  const removeItem = useCallback((variantId: string) => {
    setItems((current) => current.filter((i) => i.variantId !== variantId))
  }, [])

  const clear = useCallback(() => setItems([]), [])
  const openDrawer = useCallback(() => setIsOpen(true), [])
  const closeDrawer = useCallback(() => setIsOpen(false), [])

  const value = useMemo<CartState>(() => {
    const count = items.reduce((acc, i) => acc + i.qty, 0)
    const subtotalMinor = items.reduce((acc, i) => acc + i.unitPrice.amountMinor * i.qty, 0)
    return {
      items,
      count,
      subtotalMinor,
      currency: items[0]?.unitPrice.currency ?? "THB",
      hydrated,
      isOpen,
      addItem,
      setQty,
      removeItem,
      clear,
      openDrawer,
      closeDrawer,
    }
  }, [items, hydrated, isOpen, addItem, setQty, removeItem, clear, openDrawer, closeDrawer])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartState {
  const context = useContext(CartContext)
  if (!context) throw new Error("useCart must be used inside <CartProvider>")
  return context
}
