import { hashPassword } from "better-auth/crypto"
import { eq } from "drizzle-orm"
import { createDb } from "./client"
import { loadRootEnv } from "./load-env"
import { account, user } from "./schema"

loadRootEnv()

const email = process.env.NEW_ADMIN_EMAIL
const password = process.env.NEW_ADMIN_PASSWORD
const role = process.env.NEW_ADMIN_ROLE === "owner" ? ("owner" as const) : ("admin" as const)
if (!email || !password) {
  console.error("NEW_ADMIN_EMAIL / NEW_ADMIN_PASSWORD not set (use scripts/create-admin.mjs)")
  process.exit(1)
}

const db = createDb(
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5439/brand_dev",
  { max: 2 },
)

const existing = await db.select().from(user).where(eq(user.email, email.toLowerCase()))
if (existing.length > 0) {
  console.error(`A user with email ${email} already exists.`)
  process.exit(1)
}

const id = crypto.randomUUID()
await db.insert(user).values({
  id,
  name: email.split("@")[0] ?? "Admin",
  email: email.toLowerCase(),
  emailVerified: true,
  role,
})
await db.insert(account).values({
  id: crypto.randomUUID(),
  accountId: id,
  providerId: "credential",
  issuer: "local:credential",
  userId: id,
  password: await hashPassword(password),
})
console.log(
  `Created ${role} account for ${email}. They should change the password after first sign-in.`,
)
process.exit(0)
