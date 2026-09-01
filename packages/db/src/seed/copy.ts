/**
 * Every seeded English string lives here so the owner can read the launch
 * content in one file. The storefront must look like a real shop after
 * `pnpm db:seed` — no lorem ipsum anywhere.
 */

export const brand = {
  name: "ARTHEN",
  tagline: "Considered streetwear, made in Bangkok",
  contactEmail: "hello@arthen.example",
  contactPhone: "+66 80 000 0000",
  contactAddress: "Bangkok, Thailand",
  socialLinks: {
    instagram: "https://instagram.com/arthen.bkk",
    tiktok: "https://tiktok.com/@arthen.bkk",
    line: "https://line.me/R/ti/p/@arthen",
  },
  seoTitle: "ARTHEN — Considered streetwear, made in Bangkok",
  seoDescription:
    "Small-batch garments cut in heavyweight fabrics and finished by hand in Bangkok. Pre-order Drop 01 now.",
  shippingNote:
    "Orders ship nationwide from Bangkok. Tracked delivery within 1–2 business days of dispatch.",
  announcements: [
    "DROP 01 — PRE-ORDER OPEN",
    "FREE SHIPPING ON ORDERS OVER ฿4,000",
    "MADE IN BANGKOK IN SMALL BATCHES",
  ],
}

export const product = {
  slug: "varuna-pants",
  name: "Varuna Pants",
  subtitle: "Wide-leg utility trouser in 340gsm brushed cotton twill",
  description: [
    "A wide, straight-falling trouser cut from dense 340gsm brushed cotton twill.",
    "The Varuna sits high on the waist and drops in one clean line to a stacked hem, with a deep double-pleat that keeps the volume moving when you walk. Finished with a hidden hook closure, reinforced belt loops, and two angled side pockets deep enough to actually use.",
    "Cut, sewn, and bar-tacked in a small Bangkok workshop. Each batch is made to order — the fabric is milled once, and when a size is gone, it is gone.",
  ].join("\n\n"),
  story: [
    "We started ARTHEN with a simple irritation: streetwear that photographs well and falls apart in a season.",
    "The Varuna is our answer. One silhouette, obsessed over — the twill is milled to our weight spec in Samut Prakan, pre-washed so the drape survives the laundry, and sewn by a two-person team that has been making trousers for twenty years. We would rather make one pant properly than ten approximately.",
  ].join("\n\n"),
  material:
    "Shell: 100% cotton brushed twill, 340gsm, pre-washed. Pocketing: 100% cotton poplin. Hardware: YKK zip, corozo button.",
  careInstructions:
    "Machine wash cold, inside out, with like colours. Hang dry — skip the dryer; it is what kills the drape. Cool iron if needed. The twill softens and moulds to you from the third wash onward.",
  priceMinor: 269000,
  shippingMinor: 5000,
  minQuantity: 40,
  seoTitle: "Varuna Pants — wide-leg heavyweight twill trouser | ARTHEN",
  seoDescription:
    "Wide-leg trouser in 340gsm brushed cotton twill, cut and sewn in Bangkok. Pre-order — made to order in one batch.",
  sizeChart: {
    columns: [
      "Size",
      "Waist (cm)",
      "Hip (cm)",
      "Front rise (cm)",
      "Inseam (cm)",
      "Leg opening (cm)",
    ],
    rows: [
      { label: "S", values: ["72", "108", "31", "66", "24"] },
      { label: "M", values: ["77", "113", "32", "67", "25"] },
      { label: "L", values: ["82", "118", "33", "68", "26"] },
      { label: "XL", values: ["88", "124", "34", "68", "27"] },
      { label: "XXL", values: ["96", "132", "35", "69", "28"] },
    ],
    note: "Garment measurements, taken flat and doubled where relevant. Between sizes? Size down — the cut runs roomy. Or send us your height and weight at checkout and we will confirm your size before production.",
  },
  images: [
    {
      key: "products/varuna-pants/01.svg",
      alt: "Varuna Pants in stone — front view on light grey backdrop",
    },
    {
      key: "products/varuna-pants/02.svg",
      alt: "Varuna Pants in stone — back view showing pocket detail",
    },
    {
      key: "products/varuna-pants/03.svg",
      alt: "Varuna Pants in stone — side profile with stacked hem",
    },
    {
      key: "products/varuna-pants/04.svg",
      alt: "Close-up of double pleat and hidden hook closure",
    },
    { key: "products/varuna-pants/05.svg", alt: "Macro of 340gsm brushed twill weave" },
    { key: "products/varuna-pants/06.svg", alt: "Varuna Pants worn, three-quarter view" },
  ],
}

export const collection = {
  slug: "drop-01",
  name: "Drop 01",
  description:
    "The first ARTHEN release: one trouser, made properly. Pre-order runs while the batch is open; production starts the day it closes.",
  heroKey: "content/collection-drop-01.svg",
  releasedAt: "2026-08-01",
  seoTitle: "Drop 01 — ARTHEN",
  seoDescription: "ARTHEN Drop 01 pre-order: the Varuna wide-leg twill trouser, made in Bangkok.",
}

export const homeContent = {
  // Full-viewport intro panel, first thing on the page. `effect: "bloom"`
  // arms the halftone garden; the storefront drops to bare black on its own
  // under saveData, and draws the garden in one frame under reduced motion.
  gate: {
    effect: "bloom",
    showSubscribe: true,
    navItems: ["shop", "lookbook", "shipping", "contact", "retail stores", "the story"],
    density: "auto",
  },
  hero: {
    imageKey: "content/hero-01.svg",
    heading: "Drop 01 — the Varuna Pants",
    subheading:
      "One silhouette, milled, cut and sewn in Bangkok. Pre-order while the batch is open.",
    ctaLabel: "Shop the drop",
    ctaHref: "/products/varuna-pants",
  },
  featureRow: {
    items: [
      { icon: "quality", label: "Made in Bangkok", description: "Small-batch, sewn by hand" },
      { icon: "shipping", label: "Tracked shipping", description: "Nationwide in 1–2 days" },
      { icon: "secure", label: "PromptPay checkout", description: "Scan, transfer, done" },
      { icon: "chat", label: "Real support", description: "LINE us about fit any time" },
    ],
  },
  editorial: {
    heading: "Made to order, on purpose",
    body: "We only mill fabric for the pieces you order. It means a short wait — and zero landfill batches. Every pre-order is confirmed by hand, cut in one production run, and shipped with its own tracking. If the drop does not reach its minimum, every order is refunded in full. That is the deal, in plain words.",
    ctaLabel: "Read how pre-orders work",
    ctaHref: "/pages/pre-order-policy",
  },
  imageBanner: {
    imageKey: "content/banner-01.svg",
    caption: "The workshop, Charoen Krung — where every Varuna is sewn",
  },
  newsletter: {
    heading: "Get the next drop first",
    subheading: "One email per drop. Sizing reminders, nothing else.",
  },
  faqTitle: "Questions, answered",
  reviewsTitle: "Worn and reviewed",
  gridTitle: "The drop",
}

export const faqs = [
  {
    question: "What does pre-order actually mean?",
    answer:
      "You order and pay now; we cut and sew the batch after the pre-order window closes, then ship every order at once. The estimated ship date is shown on the product page and on your order status page.",
  },
  {
    question: "What happens if the drop does not reach its minimum?",
    answer:
      "Each drop has a minimum batch size (shown as progress on the product page). If we do not reach it by the closing date, we refund every order in full within 7 days — you do not have to ask.",
  },
  {
    question: "How do I pay?",
    answer:
      "By PromptPay bank transfer. At checkout you get a QR code with the exact amount — scan it with any Thai banking app, then upload your payment slip on the same page. We verify slips by hand, usually within a few hours.",
  },
  {
    question: "Which size should I get?",
    answer:
      "Check the size chart on the product page — the measurements are of the garment itself. The cut runs roomy, so if you are between sizes, size down. You can also add your height and weight at checkout and we will message you if we would pick a different size.",
  },
  {
    question: "When will my order ship?",
    answer:
      "Production starts when the pre-order closes and takes about four weeks. Your order status page shows the estimated ship date, and you will get a tracking number the day it leaves Bangkok.",
  },
  {
    question: "Can I change or cancel my order?",
    answer:
      "You can cancel for a full refund any time before production starts — message us on LINE with your order number. After production starts, we can no longer cancel, because your piece is already being made.",
  },
  {
    question: "What is your return policy?",
    answer:
      "Wrong size? We exchange within 14 days of delivery, unworn with tags, as long as stock allows. Faulty items are replaced or refunded in full, shipping on us. Full details are in the returns policy.",
  },
  {
    question: "Do you ship outside Thailand?",
    answer:
      "Not yet. This launch ships within Thailand only — international shipping is planned for a later drop. Join the waitlist and we will email you when it opens.",
  },
]

export const reviewsSeed = [
  {
    authorName: "Pattarapol S.",
    rating: 5,
    title: "The weight is the point",
    body: "You feel the 340gsm the second you pick them up. They stack exactly like the photos and the pleat does not collapse after sitting. Sized down per their advice — spot on.",
    isFeatured: true,
    daysAgo: 6,
  },
  {
    authorName: "Mint K.",
    rating: 5,
    title: "Finally, pants that survive the wash",
    body: "Third wash and the drape is actually better than new. The hidden hook is a small thing that makes the front sit completely flat. Worth the pre-order wait.",
    isFeatured: true,
    daysAgo: 11,
  },
  {
    authorName: "Chayut W.",
    rating: 4,
    title: "Roomy — trust the chart",
    body: "Great fabric and finishing. Only note: they run big. I am usually L and the M fits perfectly. Use the measurements, not your usual size.",
    isFeatured: true,
    daysAgo: 15,
  },
  {
    authorName: "Beam T.",
    rating: 5,
    title: "Bangkok heat approved",
    body: "Was worried heavyweight twill would be brutal in April. The weave breathes better than expected and the wide leg keeps the air moving. Pockets fit a phone and keys with room left.",
    isFeatured: true,
    daysAgo: 21,
  },
  {
    authorName: "Nadia R.",
    rating: 5,
    title: "Quiet, considered, well made",
    body: "No loud branding, just a properly constructed trouser. Bar tacks everywhere it matters. The slip-payment flow was smoother than most card checkouts.",
    isFeatured: false,
    daysAgo: 27,
  },
  {
    authorName: "Krit A.",
    rating: 4,
    title: "Good first drop",
    body: "Solid pants and honest communication — they messaged me about my size before cutting. Shipping took the full four weeks stated. Would order the next colour.",
    isFeatured: false,
    daysAgo: 33,
  },
]

export const pagesSeed = [
  {
    slug: "contact",
    title: "Contact",
    body: `Write to us and a person answers — usually the same day, always within two.

## Email

hello@arthen.example — orders, sizing, returns, wholesale, anything.

## LINE

@arthen. The fastest way to ask about fit before you order; send your usual size and we will tell you what to take.

## Post

Bangkok, Thailand. Returns need an address confirmed by email first, so message us before sending anything back.

## Hours

Monday to Friday, 10:00–18:00 ICT. Messages sent over the weekend are answered on Monday.`,
  },
  {
    slug: "retail-stores",
    title: "Retail Stores",
    body: `ARTHEN has no shop of its own. The pieces are carried by a short list of stockists, and the list stays short on purpose — we would rather be in four rooms that suit the clothes than in forty that do not.

## Bangkok

[STOCKIST NAME] — [ADDRESS], Bangkok. [OPENING HOURS].

## Elsewhere

Nothing outside Bangkok yet. When that changes it will be listed here first.

## Stocking us

If you run a shop and think the clothes belong in it, write to hello@arthen.example with a few photographs of the room. We answer every one, including the noes.`,
  },
  {
    slug: "the-story",
    title: "The Story",
    body: `ARTHEN started because a pair of trousers wore out and nothing on sale was worth replacing them with.

## How it is made

Every release is one silhouette, developed over months rather than seasons. The pattern is cut and sewn by a two-person workshop on Charoen Krung Road; the fabric is milled to our own weight specification in Samut Prakan. A batch is forty pieces at most, because that is what two people can sew properly before the next one begins.

## Why so little of it

Making to order means nothing is over-produced and nothing is dumped. The budget goes into cloth and construction instead of into a warehouse. It costs you a wait; it buys a garment that exists because someone asked for it.

## Where it goes

Slowly. One more trouser, then a shirt, then whatever the workshop can hold to the same standard.

Write to us at hello@arthen.example or on LINE @arthen.`,
  },
  {
    slug: "about",
    title: "About Us",
    body: `ARTHEN is a small clothing label based in Bangkok.

We make few things, slowly. Each release is one silhouette developed over months with a two-person sewing workshop on Charoen Krung Road, using fabric milled to our own weight specification in Samut Prakan. Nothing is mass-produced; most pieces are made to order through pre-order drops.

## Why pre-order

Making to order means we never over-produce, never dump unsold stock, and can put the budget into fabric and construction instead of warehousing. You wait a little longer; you get a garment that was made because you asked for it.

## The name

Varuna — the first trouser — borrows its name from the god of water and oaths. A reminder to keep promises: about materials, about timelines, about refunds when a batch does not happen.

Questions? Write to us at hello@arthen.example or on LINE @arthen.`,
  },
  {
    slug: "pre-order-policy",
    title: "Pre-order Policy",
    body: `## How a drop works

1. A drop opens with a fixed pre-order window and a minimum batch size.
2. You order and pay by PromptPay transfer. Your slip is verified by hand within 24 hours.
3. When the window closes, fabric is milled and production begins — about four weeks.
4. Every order ships at once, each with its own tracking number.

## The minimum-quantity condition

Each drop needs a minimum number of orders to go into production. Progress is shown on the product page.

**If the minimum is not reached by the closing date, every order is refunded in full within 7 days.** You do not need to contact us — refunds are issued automatically to the account that paid.

## Payment holds

An unpaid order holds its size for 24 hours. If no payment slip is uploaded in that time, the order expires and the size returns to the pool. Upload your slip on the payment page; if it is rejected (wrong amount, unreadable), you will get an email with the reason and a fresh 24 hours to fix it.

## Changing your order

Size changes are free any time before production starts — message LINE @arthen with your order number.`,
  },
  {
    slug: "shipping-policy",
    title: "Shipping Policy",
    body: `## Where we ship

This launch ships within Thailand only. International shipping opens in a later drop — join the waitlist to be told first.

## Cost and timing

- Flat ฿50 tracked shipping per order.
- Pre-order items ship together when the batch completes (estimated date on your order page).
- In-stock items ship within 2 business days of payment verification.
- Delivery is 1–2 business days nationwide once dispatched.

## Tracking

You will receive the tracking number by email the day your parcel leaves Bangkok, and it appears on your order status page at the same time.

## Address changes

Wrong address? Message LINE @arthen with your order number before dispatch and we will update it. After dispatch we cannot redirect a parcel.`,
  },
  {
    slug: "returns-policy",
    title: "Returns & Exchanges",
    body: `## Size exchanges

Within 14 days of delivery, unworn with tags attached, we exchange for a different size while stock allows. On made-to-order drops, exchange stock is limited to the small buffer we cut per size — first come, first served.

To start an exchange, message LINE @arthen with your order number and the size you need. You cover shipping back to us; we cover shipping the replacement to you.

## Faulty items

If anything is wrong with the construction — a seam, a closure, the fabric — send us a photo within 30 days. We repair, replace, or refund in full, and shipping both ways is on us. This is on top of your rights under Thai consumer law.

## What we cannot take back

Worn or washed items (except faults), and items returned without prior contact.`,
  },
  {
    slug: "refund-policy",
    title: "Refund Policy",
    body: `## When refunds happen

- **Drop below minimum:** the batch is cancelled and every order is refunded in full within 7 days, automatically.
- **Cancellation before production:** full refund within 7 days of your request.
- **Faulty item:** full refund (or replacement, your choice) once we receive photos or the returned piece.
- **Rejected payment above the order amount:** any over-transfer is refunded with your order confirmation.

## How refunds are paid

Refunds go by bank transfer to the account that made the original PromptPay payment. We will confirm the account name with you on LINE or email before transferring.

## Timing

We issue refunds within 7 days of approval. Interbank transfers can take 1–2 business days to appear.`,
  },
  {
    slug: "cancellation-policy",
    title: "Cancellation Policy",
    body: `## Before production starts

Cancel any time for a full refund — message LINE @arthen or email hello@arthen.example with your order number. "Production starts" is the working day after the pre-order window closes; until then, cancellation is unconditional.

## After production starts

Once fabric is cut, your piece exists — we can no longer cancel the order. You can still exchange the size after delivery under the returns policy.

## Unpaid orders

Orders with no verified payment expire automatically after 24 hours and release their reserved size. Expired orders need no cancellation — just order again if you change your mind.`,
  },
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    body: `## What we collect

To fulfil an order we collect: your name, email, phone number, shipping address, optional LINE ID, optional height and weight (for size advice), and the payment slip you upload.

## What we use it for

- Fulfilling and shipping your order, and contacting you about it.
- Verifying payment.
- Size recommendations, when you share fit information.
- The waitlist and drop announcements, when you opt in.

We do not sell or share your data with anyone except the delivery carrier (name, address, phone — what is needed to deliver) and our infrastructure providers, who process it on our behalf.

## Retention and your rights

Order records are kept as required by Thai tax law. Waitlist entries are kept until you unsubscribe. Under the PDPA you may request a copy of your data or its deletion (where the law allows) at hello@arthen.example — we respond within 30 days.`,
  },
  {
    slug: "terms-of-service",
    title: "Terms of Service",
    body: `## The basics

These terms govern purchases from ARTHEN ("we", "us"). Placing an order means you accept them. Thai law applies.

## Orders and payment

An order is confirmed when your PromptPay transfer is verified against the exact order amount. We may reject a payment that does not match; you will be told why and given time to correct it. Prices include VAT where applicable; shipping is charged as shown at checkout.

## Pre-orders

Pre-order timelines are estimates given in good faith. The minimum-quantity refund condition in the Pre-order Policy is part of these terms. If production is delayed more than 21 days past the estimate, you may cancel for a full refund.

## Products

Colours can render differently on screens; measurements in the size chart control over photos. Each batch is made in limited numbers and availability is not guaranteed.

## Liability

Nothing in these terms limits rights you have under the Thai Consumer Protection Act. Beyond what the law requires, our liability is limited to the amount you paid for the order concerned.

## Contact

ARTHEN, Bangkok, Thailand — hello@arthen.example · LINE @arthen`,
  },
]

/** 30 varied waitlist rows; XXL-heavy because the size sold out. */
export const waitlistSeed = Array.from({ length: 30 }, (_, i) => {
  const sizes = ["S", "M", "L", "XL", "XXL", "XXL", "M", "L", "XXL", "XL"]
  const sources = ["instagram", "tiktok", "friend", "line", null]
  const size = sizes[i % sizes.length] ?? "M"
  return {
    email: `waitlist-${String(i + 1).padStart(2, "0")}@example.com`,
    interestedSize: size,
    lineId: i % 3 === 0 ? `line_user_${i + 1}` : null,
    heightCm: 158 + ((i * 7) % 35),
    weightKg: 48 + ((i * 5) % 45),
    source: sources[i % sources.length],
  }
})
