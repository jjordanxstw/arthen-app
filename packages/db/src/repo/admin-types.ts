import type {
  collectionUpsertSchema,
  homeSectionUpsertSchema,
  productImageUpsertSchema,
  productUpsertSchema,
  variantUpsertSchema,
} from "@arthen/contracts"
import type { z } from "zod"

export type ProductUpsert = z.output<typeof productUpsertSchema>
export type VariantUpsert = z.output<typeof variantUpsertSchema>
export type CollectionUpsert = z.output<typeof collectionUpsertSchema>
export type ProductImageUpsert = z.output<typeof productImageUpsertSchema>
export type HomeSectionUpsert = z.output<typeof homeSectionUpsertSchema>
