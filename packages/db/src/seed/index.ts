import type { ThaiAddress } from "@arthen/contracts"
import {
  bangkokDateKey,
  calculateOrderTotal,
  formatOrderNumber,
  money,
  type OrderStatus,
} from "@arthen/core"
import { hashPassword } from "better-auth/crypto"
import { sql } from "drizzle-orm"
import { createDb } from "../client"
import { loadRootEnv } from "../load-env"
import {
  account,
  adminActions,
  collectionProducts,
  collections,
  faqItems,
  inventoryMovements,
  media,
  orderCounters,
  orderItems,
  orders,
  pages,
  paymentProofs,
  payments,
  productImages,
  products,
  reservations,
  reviews,
  shipments,
  siteSettings,
  subscribers,
  user,
  variants,
} from "../schema"
import {
  brand,
  collection,
  faqs,
  homeContent,
  pagesSeed,
  product,
  reviewsSeed,
  subscriberSeed,
} from "./copy"

loadRootEnv()

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5439/brand_dev"

const host = new URL(DATABASE_URL).hostname
if (host !== "localhost" && host !== "127.0.0.1" && process.env.SEED_CONFIRM !== "yes") {
  console.error(
    `Refusing to seed non-local database "${host}" without SEED_CONFIRM=yes.\n` +
      "Seeding TRUNCATES every table. For first-time production setup see SETUP.md §12.",
  )
  process.exit(1)
}

const db = createDb(DATABASE_URL, { max: 4 })

const HOURS = 3_600_000
const DAYS = 24 * HOURS
const now = new Date()
const daysAgo = (d: number, hours = 0) => new Date(now.getTime() - d * DAYS - hours * HOURS)

/**
 * The stages an order of this status has been through, and when — the same
 * hours the *At columns are set to below, so a seeded order's history and
 * its columns tell one story. Real orders get theirs from `stamped` in
 * repo/orders.ts on every move; the seed writes the finished trail directly.
 */
function trailFor(status: string, createdAt: Date): { status: OrderStatus; at: string }[] {
  const at = (hours: number) => new Date(createdAt.getTime() + hours * HOURS).toISOString()
  const path: [OrderStatus, number][] = [["pending_payment", 0]]
  const walk: [OrderStatus, number][] = [
    ["payment_submitted", 3],
    ["confirmed", 5],
    ["in_production", 24],
    ["packing", 42],
    ["shipped", 48],
    ["delivered", 96],
  ]
  const end = walk.findIndex(([s]) => s === status)
  if (end >= 0) path.push(...walk.slice(0, end + 1))
  else if (status === "cancelled") path.push(["cancelled", 8])
  else if (status === "expired") path.push(["expired", 24])
  else if (status === "refunded") path.push(...walk.slice(0, 2), ["refunded", 120])
  return path.map(([s, h]) => ({ status: s, at: at(h) }))
}

const address = (
  recipient: string,
  district: string,
  province: string,
  postal: string,
): ThaiAddress => ({
  recipient,
  phone: "0812345678",
  line1: "99/1 Example Road",
  subdistrict: "Khlong Toei",
  district,
  province,
  postalCode: postal,
})

async function main(): Promise<void> {
  console.log("── Seeding ARTHEN ──")

  // Wipe everything (dev convenience; guarded above for non-local hosts).
  await db.execute(
    sql.raw(`TRUNCATE TABLE
      admin_actions, media, subscribers, refunds, notifications, discount_redemptions, discounts, inventory_movements, shipments,
      payment_proofs, payments, processed_events, reservations, order_items,
      orders, order_counters, collection_products, collections, product_images,
      variants, products, holding_notes, faq_items, pages, reviews,
      site_settings, verification, session, account, "user"
    CASCADE`),
  )

  // ── Owner ─────────────────────────────────────────────────────────
  const adminEmail = process.env.ADMIN_EMAIL || "owner@arthen.local"
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD || "arthen-dev-password"
  if (!process.env.ADMIN_EMAIL) {
    console.warn("ADMIN_EMAIL not set — using owner@arthen.local / arthen-dev-password (dev only)")
  }
  const ownerId = crypto.randomUUID()
  await db.insert(user).values({
    id: ownerId,
    name: "Owner",
    email: adminEmail,
    emailVerified: true,
    role: "owner",
  })
  await db.insert(account).values({
    id: crypto.randomUUID(),
    accountId: ownerId,
    providerId: "credential",
    issuer: "local:credential",
    userId: ownerId,
    password: await hashPassword(adminPassword),
  })

  // ── Site settings ─────────────────────────────────────────────────
  await db.insert(siteSettings).values({
    id: 1,
    announcementItems: brand.announcements,
    announcementActive: true,
    brandName: brand.name,
    tagline: brand.tagline,
    contactEmail: brand.contactEmail,
    contactPhone: brand.contactPhone,
    contactAddress: brand.contactAddress,
    socialLinks: brand.socialLinks,
    defaultSeoTitle: brand.seoTitle,
    defaultSeoDescription: brand.seoDescription,
    ogImageR2Key: "content/og.svg",
    shippingNote: brand.shippingNote,
    // The cover is the whole homepage: one screen, the way a game opens on its
    // menu. `effect: "none"` keeps the panel and drops the pixel room.
    cover: homeContent.cover,
  })

  // ── Product, variants, images ─────────────────────────────────────
  const productRows = await db
    .insert(products)
    .values({
      slug: product.slug,
      name: product.name,
      subtitle: product.subtitle,
      description: product.description,
      story: product.story,
      material: product.material,
      careInstructions: product.careInstructions,
      sellingMode: "preorder",
      status: "active",
      currency: "THB",
      priceMinor: product.priceMinor,
      shippingMinor: product.shippingMinor,
      sizeChart: product.sizeChart,
      preorderOpensAt: daysAgo(24),
      preorderClosesAt: new Date(now.getTime() + 21 * DAYS),
      estimatedShipDate: new Date(now.getTime() + 56 * DAYS).toISOString().slice(0, 10),
      minQuantity: product.minQuantity,
      sortOrder: 0,
      isFeatured: true,
      seoTitle: product.seoTitle,
      seoDescription: product.seoDescription,
      publishedAt: daysAgo(24),
      createdAt: daysAgo(30),
    })
    .returning({ id: products.id })
  const productId = productRows[0]?.id
  if (!productId) throw new Error("product insert failed")

  const sizeSpec = [
    { size: "S", quota: 10, claimed: 0 },
    { size: "M", quota: 22, claimed: 0 },
    { size: "L", quota: 24, claimed: 0 },
    { size: "XL", quota: 17, claimed: 0 },
    { size: "XXL", quota: 7, claimed: 7 }, // pre-sold at pop-up → sold out state in UI
  ]
  const variantRows = await db
    .insert(variants)
    .values(
      sizeSpec.map((s, index) => ({
        productId,
        sku: `ARTH-VRN-STN-${s.size}`,
        size: s.size,
        color: "Stone",
        quota: s.quota,
        claimed: s.claimed,
        stock: 0,
        reserved: 0,
        weightGrams: 640,
        isActive: true,
        sortOrder: index,
      })),
    )
    .returning({ id: variants.id, size: variants.size, sku: variants.sku })
  const variantBySize = new Map(variantRows.map((v) => [v.size, v]))
  const requireVariant = (size: string) => {
    const v = variantBySize.get(size)
    if (!v) throw new Error(`missing variant ${size}`)
    return v
  }

  await db.insert(productImages).values(
    product.images.map((image, index) => ({
      productId,
      r2Key: image.key,
      alt: image.alt,
      width: 1200,
      height: 1500,
      sortOrder: index,
    })),
  )

  const xxl = requireVariant("XXL")
  await db.insert(inventoryMovements).values({
    variantId: xxl.id,
    delta: 7,
    mode: "quota",
    reason: "adjust",
    refType: "manual",
    actorId: ownerId,
    note: "Pre-sold at Charoen Krung pop-up before launch",
    createdAt: daysAgo(20),
  })

  // ── Collection ────────────────────────────────────────────────────
  const collectionRows = await db
    .insert(collections)
    .values({
      slug: collection.slug,
      name: collection.name,
      description: collection.description,
      heroR2Key: collection.heroKey,
      releasedAt: collection.releasedAt,
      isActive: true,
      sortOrder: 0,
      seoTitle: collection.seoTitle,
      seoDescription: collection.seoDescription,
    })
    .returning({ id: collections.id })
  const collectionId = collectionRows[0]?.id
  if (!collectionId) throw new Error("collection insert failed")
  await db.insert(collectionProducts).values({ collectionId, productId, sortOrder: 0 })

  // ── FAQ, reviews, pages ───────────────────────────────────────────
  await db.insert(faqItems).values(faqs.map((f, position) => ({ ...f, position, isActive: true })))
  await db.insert(reviews).values(
    reviewsSeed.map((r) => ({
      authorName: r.authorName,
      rating: r.rating,
      title: r.title,
      body: r.body,
      productId,
      isFeatured: r.isFeatured,
      isPublished: true,
      reviewedAt: daysAgo(r.daysAgo),
    })),
  )
  await db.insert(pages).values(
    pagesSeed.map((p) => ({
      slug: p.slug,
      title: p.title,
      body: p.body,
      isPublished: true,
      seoTitle: null,
      seoDescription: null,
      updatedAt: daysAgo(2),
    })),
  )

  // ── Orders: one per status ────────────────────────────────────────
  interface SeedOrder {
    status:
      | "pending_payment"
      | "payment_submitted"
      | "confirmed"
      | "in_production"
      | "packing"
      | "shipped"
      | "delivered"
      | "expired"
      | "cancelled"
      | "refunded"
    items: { size: string; qty: number }[]
    createdDaysAgo: number
    customer: { name: string; email: string; district: string; province: string; postal: string }
    heightCm?: number
    weightKg?: number
    note?: string
  }

  const seedOrders: SeedOrder[] = [
    {
      status: "pending_payment",
      items: [{ size: "M", qty: 1 }],
      createdDaysAgo: 0,
      customer: {
        name: "Napat C.",
        email: "napat@example.com",
        district: "Watthana",
        province: "Bangkok",
        postal: "10110",
      },
      heightCm: 175,
      weightKg: 68,
    },
    {
      status: "payment_submitted",
      items: [{ size: "L", qty: 2 }],
      createdDaysAgo: 0,
      customer: {
        name: "Fern A.",
        email: "fern@example.com",
        district: "Chatuchak",
        province: "Bangkok",
        postal: "10900",
      },
      note: "Please pack the two pairs separately",
    },
    {
      status: "confirmed",
      items: [
        { size: "M", qty: 1 },
        { size: "XL", qty: 1 },
      ],
      createdDaysAgo: 1,
      customer: {
        name: "Korn P.",
        email: "korn@example.com",
        district: "Mueang",
        province: "Chiang Mai",
        postal: "50000",
      },
      heightCm: 182,
      weightKg: 85,
    },
    {
      status: "in_production",
      items: [{ size: "L", qty: 1 }],
      createdDaysAgo: 3,
      customer: {
        name: "Praew S.",
        email: "praew@example.com",
        district: "Hat Yai",
        province: "Songkhla",
        postal: "90110",
      },
    },
    {
      status: "packing",
      items: [{ size: "S", qty: 1 }],
      createdDaysAgo: 4,
      customer: {
        name: "Ice T.",
        email: "ice@example.com",
        district: "Bang Na",
        province: "Bangkok",
        postal: "10260",
      },
      heightCm: 160,
      weightKg: 52,
    },
    {
      status: "shipped",
      items: [{ size: "M", qty: 2 }],
      createdDaysAgo: 5,
      customer: {
        name: "Golf W.",
        email: "golf@example.com",
        district: "Mueang",
        province: "Khon Kaen",
        postal: "40000",
      },
    },
    {
      status: "delivered",
      items: [{ size: "XL", qty: 1 }],
      createdDaysAgo: 6,
      customer: {
        name: "Ploy N.",
        email: "ploy@example.com",
        district: "Phra Khanong",
        province: "Bangkok",
        postal: "10260",
      },
    },
    {
      status: "expired",
      items: [{ size: "M", qty: 1 }],
      createdDaysAgo: 3,
      customer: {
        name: "Bank K.",
        email: "bank@example.com",
        district: "Din Daeng",
        province: "Bangkok",
        postal: "10400",
      },
    },
    {
      status: "cancelled",
      items: [{ size: "S", qty: 1 }],
      createdDaysAgo: 2,
      customer: {
        name: "June M.",
        email: "june@example.com",
        district: "Mueang",
        province: "Phuket",
        postal: "83000",
      },
      note: "Cancelled by customer request on LINE",
    },
    {
      status: "refunded",
      items: [{ size: "L", qty: 1 }],
      createdDaysAgo: 8,
      customer: {
        name: "Arm D.",
        email: "arm@example.com",
        district: "Lat Phrao",
        province: "Bangkok",
        postal: "10230",
      },
    },
  ]

  const seqByDate = new Map<string, number>()
  const holdsClaim = new Set([
    "pending_payment",
    "payment_submitted",
    "confirmed",
    "in_production",
    "packing",
    "shipped",
    "delivered",
  ])

  for (const spec of seedOrders) {
    const createdAt = daysAgo(spec.createdDaysAgo, 2)
    const dateKey = bangkokDateKey(createdAt)
    const seq = (seqByDate.get(dateKey) ?? 0) + 1
    seqByDate.set(dateKey, seq)
    const orderNumber = formatOrderNumber(seq, createdAt)

    const lines = spec.items.map((i) => ({
      variant: requireVariant(i.size),
      size: i.size,
      qty: i.qty,
    }))
    const totals = calculateOrderTotal({
      items: lines.map((l) => ({ unitPrice: money(product.priceMinor), qty: l.qty })),
      shipping: money(product.shippingMinor),
    })

    const confirmed = [
      "confirmed",
      "in_production",
      "packing",
      "shipped",
      "delivered",
      "refunded",
    ].includes(spec.status)
    const expiresAt =
      spec.status === "pending_payment"
        ? new Date(now.getTime() + 6 * HOURS)
        : spec.status === "payment_submitted"
          ? new Date(now.getTime() + 48 * HOURS)
          : new Date(createdAt.getTime() + 24 * HOURS)

    const orderRows = await db
      .insert(orders)
      .values({
        orderNumber,
        payToken: crypto.randomUUID().replace(/-/g, ""),
        email: spec.customer.email,
        phone: "0812345678",
        status: spec.status,
        sellingMode: "preorder",
        currency: "THB",
        subtotalMinor: totals.subtotal.amountMinor,
        shippingMinor: totals.shipping.amountMinor,
        discountMinor: 0,
        totalMinor: totals.total.amountMinor,
        shippingAddress: address(
          spec.customer.name,
          spec.customer.district,
          spec.customer.province,
          spec.customer.postal,
        ),
        customerHeightCm: spec.heightCm ?? null,
        customerWeightKg: spec.weightKg ?? null,
        note: spec.note ?? null,
        expiresAt,
        createdAt,
        statusHistory: trailFor(spec.status, createdAt),
        confirmedAt: confirmed ? new Date(createdAt.getTime() + 5 * HOURS) : null,
        shippedAt: ["shipped", "delivered"].includes(spec.status)
          ? new Date(createdAt.getTime() + 2 * DAYS)
          : null,
        cancelledAt: spec.status === "cancelled" ? new Date(createdAt.getTime() + 8 * HOURS) : null,
      })
      .returning({ id: orders.id })
    const orderId = orderRows[0]?.id
    if (!orderId) throw new Error("order insert failed")

    await db.insert(orderItems).values(
      lines.map((l) => ({
        orderId,
        variantId: l.variant.id,
        skuSnapshot: l.variant.sku,
        productNameSnapshot: product.name,
        sizeSnapshot: l.size,
        colorSnapshot: "Stone",
        imageR2KeySnapshot: product.images[0]?.key ?? null,
        unitPriceMinor: product.priceMinor,
        qty: l.qty,
      })),
    )

    const holds = holdsClaim.has(spec.status)
    await db.insert(reservations).values(
      lines.map((l) => ({
        orderId,
        variantId: l.variant.id,
        qty: l.qty,
        mode: "quota" as const,
        expiresAt,
        // consumed (confirmed+) or released (expired/cancelled/refunded) reservations are closed
        released: spec.status !== "pending_payment" && spec.status !== "payment_submitted",
      })),
    )

    // Movement ledger: every order claimed at creation…
    await db.insert(inventoryMovements).values(
      lines.map((l) => ({
        variantId: l.variant.id,
        delta: l.qty,
        mode: "quota" as const,
        reason: "claim" as const,
        refType: "order",
        refId: orderId,
        createdAt,
      })),
    )
    // …and released again if it died.
    if (!holds) {
      await db.insert(inventoryMovements).values(
        lines.map((l) => ({
          variantId: l.variant.id,
          delta: -l.qty,
          mode: "quota" as const,
          reason: spec.status === "expired" ? ("release" as const) : ("cancel" as const),
          refType: "order",
          refId: orderId,
          createdAt: new Date(createdAt.getTime() + 26 * HOURS),
        })),
      )
    } else {
      // Live claim → bump the variant counter.
      for (const l of lines) {
        await db.execute(
          sql`UPDATE variants SET claimed = claimed + ${l.qty} WHERE id = ${l.variant.id}`,
        )
      }
    }

    const paymentStatus =
      spec.status === "pending_payment"
        ? ("pending" as const)
        : spec.status === "payment_submitted"
          ? ("submitted" as const)
          : spec.status === "expired"
            ? ("expired" as const)
            : spec.status === "cancelled"
              ? ("failed" as const)
              : spec.status === "refunded"
                ? ("refunded" as const)
                : ("succeeded" as const)
    const paymentRows = await db
      .insert(payments)
      .values({
        orderId,
        provider: "promptpay",
        method: "promptpay_qr",
        amountMinor: totals.total.amountMinor,
        currency: "THB",
        status: paymentStatus,
        createdAt,
        updatedAt: createdAt,
      })
      .returning({ id: payments.id })
    const paymentId = paymentRows[0]?.id
    if (!paymentId) throw new Error("payment insert failed")

    if (spec.status === "payment_submitted") {
      await db.insert(paymentProofs).values({
        paymentId,
        r2Key: "dev-seed/slip-01.svg",
        declaredAmountMinor: totals.total.amountMinor,
        paidAtDeclared: new Date(now.getTime() - 1 * HOURS),
        status: "pending",
        uploadedAt: new Date(now.getTime() - 1 * HOURS),
      })
    } else if (confirmed) {
      await db.insert(paymentProofs).values({
        paymentId,
        r2Key: "dev-seed/slip-02.svg",
        declaredAmountMinor: totals.total.amountMinor,
        paidAtDeclared: new Date(createdAt.getTime() + 4 * HOURS),
        status: "approved",
        uploadedAt: new Date(createdAt.getTime() + 4 * HOURS),
        reviewedAt: new Date(createdAt.getTime() + 5 * HOURS),
        reviewedBy: ownerId,
      })
    }

    if (spec.status === "shipped" || spec.status === "delivered") {
      await db.insert(shipments).values({
        orderId,
        carrier: "Thailand Post EMS",
        trackingNumber: `TH${String(910000000 + spec.createdDaysAgo * 137)}TH`,
        trackingUrl: `https://track.thailandpost.co.th/?trackNumber=TH${String(910000000 + spec.createdDaysAgo * 137)}TH`,
        status: spec.status === "delivered" ? "delivered" : "in_transit",
        shippedAt: new Date(createdAt.getTime() + 2 * DAYS),
        deliveredAt: spec.status === "delivered" ? new Date(createdAt.getTime() + 3 * DAYS) : null,
      })
    }
  }

  // Order counters must reflect issued numbers so live checkout never collides.
  await db
    .insert(orderCounters)
    .values([...seqByDate.entries()].map(([dateKey, counter]) => ({ dateKey, counter })))

  // ── Subscribers ───────────────────────────────────────────────────
  await db.insert(subscribers).values(
    subscriberSeed.map((s, i) => ({
      email: s.email,
      source: s.source,
      unsubscribeToken: crypto.randomUUID().replaceAll("-", ""),
      createdAt: daysAgo((i % 20) + 1, i % 12),
    })),
  )

  // ── Media library entries for the seeded assets ───────────────────
  const mediaKeys = [
    ...product.images.map((i) => ({ key: i.key, alt: i.alt, w: 1200, h: 1500 })),
    {
      key: "content/hero-01.svg",
      alt: "Varuna Pants hero — full-bleed campaign image",
      w: 2400,
      h: 1400,
    },
    {
      key: "content/banner-01.svg",
      alt: "The ARTHEN workshop on Charoen Krung Road",
      w: 2400,
      h: 1080,
    },
    { key: "content/collection-drop-01.svg", alt: "Drop 01 collection hero", w: 2400, h: 1080 },
    { key: "content/og.svg", alt: "ARTHEN — Drop 01 open graph card", w: 1200, h: 630 },
  ]
  await db.insert(media).values(
    mediaKeys.map((m) => ({
      r2Key: m.key,
      filename: m.key.split("/").pop() ?? m.key,
      mime: "image/svg+xml",
      sizeBytes: 4096,
      width: m.w,
      height: m.h,
      alt: m.alt,
      uploadedBy: ownerId,
    })),
  )

  await db.insert(adminActions).values({
    actorId: ownerId,
    actorEmail: adminEmail,
    action: "seed.run",
    entityType: "system",
    after: { orders: seedOrders.length, subscribers: subscriberSeed.length },
  })

  console.log(`
── Seed complete ──
  Product:     ${product.name} (${sizeSpec.length} sizes, XXL sold out)
  Orders:      ${seedOrders.length} — one in every status
  Subscribers: ${subscriberSeed.length} rows · FAQ: ${faqs.length} · Reviews: ${reviewsSeed.length} · Pages: ${pagesSeed.length}
  Admin login: ${adminEmail}${process.env.ADMIN_EMAIL ? "" : " / arthen-dev-password"}
`)
  process.exit(0)
}

main().catch((error) => {
  console.error("Seed failed:", error)
  process.exit(1)
})
