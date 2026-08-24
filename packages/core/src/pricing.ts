import { addMoney, type Money, money, multiplyMoney, subtractMoney } from "./money"

export interface OrderTotalInput {
  items: { unitPrice: Money; qty: number }[]
  shipping: Money
  discount?: Money
}

export interface OrderTotal {
  subtotal: Money
  shipping: Money
  discount: Money
  total: Money
}

/**
 * The single authority on order pricing. Checkout recomputes everything
 * through this — client-submitted amounts are never trusted.
 */
export function calculateOrderTotal(input: OrderTotalInput): OrderTotal {
  const currency = input.shipping.currency
  const subtotal = input.items.reduce(
    (acc, item) => addMoney(acc, multiplyMoney(item.unitPrice, item.qty)),
    money(0, currency),
  )
  const discount = input.discount ?? money(0, currency)
  const beforeDiscount = addMoney(subtotal, input.shipping)
  const afterDiscount = subtractMoney(beforeDiscount, discount)
  // A discount can never push the total below zero.
  const total = afterDiscount.amountMinor < 0 ? money(0, currency) : afterDiscount
  return { subtotal, shipping: input.shipping, discount, total }
}
