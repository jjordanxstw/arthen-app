/**
 * Every user-facing string in the storefront lives here (spec §0) — swap or
 * translate without touching markup. Dynamic content (products, pages,
 * announcements) comes from the API, which the admin edits.
 */
export const copy = {
  brandFallback: "ARTHEN",

  nav: {
    open: "Open menu",
    close: "Close menu",
    cart: "Cart",
    currency: "Currency",
    search: "Search",
    lookbook: "Lookbook",
    skipToContent: "skip to content",
    /* What the caption bar says the chrome has open. Our own handle: a title
       bar carrying anyone else's brand would be their mark on our chrome. */
    windowTitle: "arthen_authentic.art",
  },

  lookbook: {
    title: "Lookbook",
    back: "Back",
    empty: "The lookbook is being reshot — check back soon.",
  },

  /* The closed shop. Everything the owner edits — the heading, the message,
     the dated log — comes from the database; these are the fixed labels and
     the fallbacks for a shop shut before anything was written. */
  holding: {
    heading: "ARTHEN",
    message: "we are updating —",
    logLabel: "What we are working on",
    wait: "back shortly. thank you for waiting.",
    subscribeLabel: "Email address",
    subscribePlaceholder: "Email address",
    subscribeButton: "Join the restock list",
    subscribeSuccess: "you are on the list. we will write when it is back.",
    subscribeError: "that did not go through. check the address and try again.",
    faqTitle: "questions",
    enterWithPassword: "enter with password",
    passwordLabel: "Password",
    passwordPlaceholder: "password",
    enter: "Enter",
    wrongPassword: "That is not it.",
    tooManyTries: "Too many tries. Wait ten minutes.",
    instagram: "instagram",
    tiktok: "tiktok",
  },

  home: {
    soldOut: "Sold out",
    viewProduct: "View product",
    newsletterPlaceholder: "subscribe",
    newsletterButton: "Subscribe",
    newsletterSuccess: "You are on the list — see you at the next drop.",
    newsletterError: "That did not go through. Check the email and try again.",
    reviewsAverageSuffix: "from verified orders",
  },

  product: {
    size: "Size",
    sizeGuide: "Size guide",
    quantity: "Quantity",
    addToCart: "Add to cart",
    adding: "Adding…",
    added: "Added to cart",
    soldOut: "Sold out",
    selectSize: "Select a size",
    statusPreorder: "Pre-order",
    statusStocked: "In stock",
    leftInStock: (n: number) => `Only ${n} left`,
    preorderNotice: "Pre-order — made to order in one batch.",
    estimatedShip: (date: string) => `Estimated ship date: ${date}`,
    preorderClosed: "Pre-order is closed",
    preorderOpens: (date: string) => `Pre-order opens ${date}`,
    accordionDescription: "Description",
    accordionMaterials: "Materials & care",
    accordionSizeGuide: "Size guide",
    accordionShipping: "Shipping & returns",
    shippingBlurb:
      "Flat ฿50 tracked shipping within Thailand. Pre-orders ship together when the batch completes; see Shipping & Returns for the full policy.",
    sizeChartTitle: "Size chart",
    measuringNote: "How to measure",
    alsoLike: "You may also like",
    reviewsTitle: "Reviews",
    reviewsSummary: (average: number, count: number) =>
      `${average.toFixed(1)} / 5 from ${count} ${count === 1 ? "buyer" : "buyers"}`,
    verifiedBuyer: "Verified buyer",
    moqProgress: (claimed: number, min: number) => `${claimed} of ${min} pieces reserved`,
    moqExplainer:
      "This drop goes into production once the minimum is reached. If it is not reached by the closing date, every order is refunded in full.",
  },

  cart: {
    title: "Cart",
    /** The cart's own page — the first step of the checkout flow. */
    pageTitle: "Your cart",
    /** The masthead slab says what the cart holds before it leads to it. */
    items: (n: number) => (n === 1 ? "1 item" : `${n} items`),
    /* The header's short form, for widths that cannot carry the total. */
    count: (n: number) => `(${n})`,
    empty: "Sorry, your cart is empty",
    emptyCta: "Return to shop",
    remove: "remove",
    increase: "Increase quantity",
    decrease: "Decrease quantity",
    /** The ledger's column heads, and the line the receipt closes on. */
    columnProduct: "Product",
    columnTotal: "Total",
    taxNote: "Tax included.",
    shippingLink: "Shipping",
    shippingCalc: "calculated at checkout",
    subtotal: "Subtotal",
    shipping: "Shipping",
    shippingNote: "Calculated from the items above — flat rate per order.",
    total: "Total",
    checkout: "Check out",
    continueShopping: "Continue shopping",
    itemSoldOut: "This size sold out — remove it to continue",
  },

  checkout: {
    title: "Checkout",
    /** The way back to step one, printed above the form. */
    backToCart: "Back to cart",
    contact: "Contact",
    email: "Email",
    phone: "Phone (Thai number)",
    lineId: "LINE ID (optional)",
    lineHint: "We use LINE for quick order updates if you prefer it over email.",
    shippingAddress: "Shipping address",
    recipient: "Recipient name",
    addressLine1: "Address line 1",
    addressLine2: "Address line 2 (optional)",
    subdistrict: "Subdistrict (Tambon)",
    district: "District (Amphoe)",
    province: "Province",
    postalCode: "Postal code",
    fitInfo: "Fit info (optional)",
    fitExplainer:
      "Share your height and weight and we will confirm your size before production — most exchanges start as a size guess.",
    heightCm: "Height (cm)",
    weightKg: "Weight (kg)",
    note: "Order note (optional)",
    summary: "Manifest",
    terms:
      "Pre-order terms: production starts when the drop closes. If the drop does not reach its minimum quantity, every order is refunded in full within 7 days.",
    discountCode: "promo code",
    applyCode: "apply",
    codeApplied: "applied",
    discountRow: "Discount",
    discountInvalid: "That code did not work.",
    placeOrder: "Place order & get QR",
    placing: "Reserving your items…",
    errorGeneric: "Something went wrong placing the order. Your card was not charged — try again.",
    errorSoldOut: (size: string) => `Size ${size} sold out while you were checking out.`,
    fieldRequired: "Required",
    invalidEmail: "Enter a valid email",
    invalidPhone: "Thai phone number, e.g. 0812345678",
    invalidPostal: "5-digit postal code",
  },

  pay: {
    title: (orderNumber: string) => `Pay for order ${orderNumber}`,
    gateIntro:
      "For your privacy, this payment page opens from your checkout confirmation or the link in our emails. Or enter the email you used at checkout:",
    gateFailed:
      "That link or email did not match this order. Enter the email you used at checkout:",
    gateButton: "Open payment page",
    amountDue: "Amount due",
    accountName: "Account name",
    scanInstruction: "Scan with any Thai banking app",
    steps: [
      "Open your banking app and scan the QR code.",
      "Check the amount and the account name match exactly.",
      "Complete the transfer.",
      "Upload your payment slip below before the timer runs out — we verify it by hand.",
    ],
    amountNote:
      "Some banking apps ignore the amount in the QR — always confirm it matches before transferring.",
    expiresIn: "Pay and upload your slip within",
    expired:
      "This order has expired and the items were released. Please do not transfer money for it. If you already did, contact us with the transfer time and amount.",
    timedOut:
      "Time is up — the payment window for this order has closed and its items were released. Please do not transfer money for it. If you already did, contact us with the transfer time and amount.",
    uploadTitle: "Upload payment slip",
    uploadHint: "Drag a photo or PDF of the slip here, or tap to choose a file",
    uploadButton: "Submit slip",
    uploading: "Uploading…",
    uploadProgress: (pct: number) => `Uploading — ${pct}%`,
    submitted: "Slip received",
    submittedBody:
      "We verify transfers by hand, usually within a few hours (24h at most). You will get an email when your order is confirmed.",
    rejected: "Your last slip was rejected",
    rejectedRetry:
      "Upload the correct slip below before the timer runs out. If this one cannot be verified either, the order will be cancelled.",
    confirmed: "This order is already confirmed — nothing more to pay.",
    fileTooLarge: "File is too large (10 MB max).",
    fileWrongType: "Use a JPG, PNG, WEBP, HEIC photo or a PDF.",
    orderLink: "View order status",
  },

  order: {
    lookupCode: "records · order lookup",
    lookupTitle: "Order tracking",
    lookupIntro: "Enter your order number and the email you used at checkout.",
    orderNumber: "Order number",
    orderNumberPlaceholder: "PO-260825-0001",
    email: "Email",
    lookupButton: "Find my order",
    notFound: "No order matches that number and email.",
    statusTitle: "Order status",
    items: "Items",
    deliveryAddress: "Delivery address",
    tracking: "Tracking",
    trackParcel: "Track parcel",
    productionNote:
      "Your piece is being made. Production takes about four weeks from the drop closing; we will email tracking the day it ships.",
    payNow: "Complete payment",
    steps: {
      placed: "Order placed",
      paid: "Payment verified",
      production: "In production",
      packed: "Packed",
      shipped: "Shipped",
      delivered: "Delivered",
    },
    statusLabel: {
      draft: "Draft",
      pending_payment: "Awaiting payment",
      payment_submitted: "Slip under review",
      confirmed: "Confirmed",
      in_production: "In production",
      packing: "Packing",
      shipped: "Shipped",
      delivered: "Delivered",
      expired: "Expired",
      cancelled: "Cancelled",
      refunded: "Refunded",
    } as Record<string, string>,
  },

  /** The cover's small print. Shorter than the footer's names for the same
      pages, because the strip along the bottom edge has one line to work in. */
  review: {
    title: "Leave a review",
    loading: "Finding your order…",
    intro: (productName: string, orderNumber: string) =>
      `How is your ${productName}? This is for order ${orderNumber}. Only your name and your words are shown.`,
    invalidLink: "This review link is not valid — use the one from your delivery email.",
    already: "This order already has a review. Thank you.",
    rating: "Rating",
    ratingLabel: (n: number) => `${n} out of 5 stars`,
    pickRating: "Pick a rating first.",
    name: "Your name",
    reviewTitle: "Title (optional)",
    body: "Your review",
    bodyHint: "How it fits, how it wears. At least ten characters.",
    submit: "Send review",
    sending: "Sending…",
    done: "Thank you.",
    doneBody: "We read every review before it goes up; yours will appear once it has been.",
    failed: "That did not go through. Try again in a moment.",
  },
  gate: {
    legal: {
      exchanges: "exchanges",
      preorder: "pre-order",
      refunds: "refunds",
      cancellations: "cancellations",
      privacy: "privacy",
      terms: "terms",
    },
  },

  /** The subscribe box's hidden label — the visible word is the placeholder. */
  subscribe: {
    email: "Email",
  },

  search: {
    title: "Search",
    placeholder: "query the archive…",
    button: "run",
    found: (n: number, q: string) =>
      n === 1 ? `1 specimen found · “${q}”` : `${n} specimens found · “${q}”`,
    noResults: "Sorry, we couldn't find that",
    browseAll: "Return to shop",
  },

  collections: {
    all: "All products",
    /** One line for both a filtered-to-nothing sheet and an empty shelf: the
        visitor cannot tell the two apart and does not need to. */
    empty: "Sorry, we couldn't find that",
    /** Only shown when something is actually narrowing the shelf. */
    emptyCta: "Show everything",
    filter: {
      search: "Search the shop",
      searchPlaceholder: "search",
      submit: "Search the shop",
      view: "View",
      open: "filter",
      apply: "apply",
      collection: "Collection",
      collectionAll: "All products",
      availability: "Availability",
      availabilityInStock: "In stock",
      availabilityOutOfStock: "Sold out",
      /** Not a rival to the two above but a different question — when it ships —
          so it can be true alongside either of them. */
      availabilityPreorder: "Pre-order",
      size: "Size",
      /** Read out to a screen reader when a box says how many it would add. */
      count: (n: number) => (n === 1 ? "1 product" : `${n} products`),
      sort: "Sort",
      sortDefault: "Default",
      sortFeatured: "Featured",
      sortNewest: "Newest",
      sortPriceAsc: "Price: low to high",
      sortPriceDesc: "Price: high to low",
      clear: "clear",
    },
  },

  /** The institution's own voice — see lib/rooms.ts for the floor plan. */
  museum: {
    onView: (n: number) => (n === 1 ? "1 work on view" : `${n} works on view`),
    preorderFact: "pre-order",
    stockedFact: "available now",
  },

  /** What survives of the footer: the colophon line, the policy strip's label,
      and the one policy link the checkout still points at directly. */
  footer: {
    preorderPolicy: "How pre-orders work",
    rights: "All rights reserved.",
    legalNav: "Policies",
  },

  errors: {
    title: "Something went wrong",
    body: "The shop hit an error loading this page. It is on our side, not yours.",
    retry: "Try again",
    errorCode: "err · load_failed",
    notFoundTitle: "404 page not found",
    notFoundBody: "Sorry about this empty page, let's head back",
    /** The 404's own way out goes home; backHome is the checkout's, and says
        something different because it is offered from a different place. */
    returnHome: "Return to home",
    backHome: "Back to the shop",
  },

  a11y: {
    breadcrumb: "Breadcrumb",
    pagination: "Pagination",
    mainNav: "Main navigation",
    gateNav: "Gate navigation",
    /* The window's three controls. Each says what it DOES, not what shape it
       is: the glyphs are a moon, a doorway and a cross, and a screen reader
       should never have to describe those. */
    fold: "Roll the window up",
    unfold: "Roll the window back down",
    floorPlan: "Open the floor plan",
    closeWindow: "Close the window — back to the gate",
    rating: (n: number) => `${n} out of 5 stars`,
  },
} as const
