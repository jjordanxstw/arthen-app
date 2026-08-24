/** Pre-order rules: a variant has a quota; each paid-for unit claims one slot. */

export interface QuotaCounts {
  quota: number
  claimed: number
}

export const availableQuota = (v: QuotaCounts): number => Math.max(0, v.quota - v.claimed)
