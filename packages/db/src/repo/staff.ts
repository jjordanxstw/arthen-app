import { AppError } from "@arthen/core"
import { hashPassword } from "better-auth/crypto"
import { and, desc, eq, ne, sql } from "drizzle-orm"
import type { Db, DbLike } from "../client"
import { account, session, twoFactor, user } from "../schema"

/**
 * Staff accounts.
 *
 * Written against the Better Auth tables directly rather than through its
 * admin plugin: the plugin wants to own `user.role` as free text and add ban
 * columns, and the shop already has `role` as a Postgres enum with a guard
 * built on it. Sessions are rows Better Auth reads back on every request (no
 * cookie cache is configured), so deleting them is how "sign out everywhere"
 * works.
 */

export type StaffRole = "owner" | "admin"

export async function listStaff(db: DbLike) {
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      twoFactorEnabled: user.twoFactorEnabled,
      createdAt: user.createdAt,
      sessions: sql<number>`(SELECT count(*)::int FROM session s WHERE s.user_id = ${user.id} AND s.expires_at > now())`,
      lastSeenAt: sql<
        string | null
      >`(SELECT max(s.updated_at)::text FROM session s WHERE s.user_id = ${user.id})`,
    })
    .from(user)
    .orderBy(desc(user.role), user.createdAt)
  return rows
}

export interface CreateStaffInput {
  email: string
  name: string
  password: string
  role: StaffRole
}

export async function createStaff(db: Db, input: CreateStaffInput) {
  const email = input.email.trim().toLowerCase()
  const existing = await db.select({ id: user.id }).from(user).where(eq(user.email, email))
  if (existing.length > 0)
    throw new AppError("VALIDATION_ERROR", "That email already has an account")

  const id = crypto.randomUUID()
  return db.transaction(async (tx) => {
    await tx
      .insert(user)
      .values({ id, name: input.name.trim(), email, emailVerified: true, role: input.role })
    await tx.insert(account).values({
      id: crypto.randomUUID(),
      accountId: id,
      providerId: "credential",
      // Better Auth ≥1.7 scopes credential accounts by this issuer; without it
      // the sign-in reports "invalid email or password".
      issuer: "local:credential",
      userId: id,
      password: await hashPassword(input.password),
    })
    return { id, email, name: input.name.trim(), role: input.role }
  })
}

/** The last owner can never be demoted or removed — someone has to hold the keys. */
async function assertNotLastOwner(db: DbLike, userId: string): Promise<void> {
  const [target] = await db.select({ role: user.role }).from(user).where(eq(user.id, userId))
  if (target?.role !== "owner") return
  const others = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(user)
    .where(and(eq(user.role, "owner"), ne(user.id, userId)))
  if ((others[0]?.count ?? 0) === 0) {
    throw new AppError("VALIDATION_ERROR", "There must always be at least one owner")
  }
}

export async function setStaffRole(db: Db, userId: string, role: StaffRole) {
  if (role === "admin") await assertNotLastOwner(db, userId)
  const rows = await db
    .update(user)
    .set({ role, updatedAt: new Date() })
    .where(eq(user.id, userId))
    .returning({ id: user.id, role: user.role })
  if (rows.length === 0) throw new AppError("NOT_FOUND", "Account not found")
  return rows[0]
}

export async function removeStaff(db: Db, userId: string) {
  await assertNotLastOwner(db, userId)
  // Sessions, accounts and TOTP cascade from the user row.
  const rows = await db.delete(user).where(eq(user.id, userId)).returning({ id: user.id })
  if (rows.length === 0) throw new AppError("NOT_FOUND", "Account not found")
}

/** Ends every session — theirs on every device. */
export async function revokeStaffSessions(db: Db, userId: string): Promise<number> {
  const rows = await db
    .delete(session)
    .where(eq(session.userId, userId))
    .returning({ id: session.id })
  return rows.length
}

export async function setStaffPassword(db: Db, userId: string, password: string): Promise<void> {
  const rows = await db
    .update(account)
    .set({ password: await hashPassword(password), updatedAt: new Date() })
    .where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
    .returning({ id: account.id })
  if (rows.length === 0) throw new AppError("NOT_FOUND", "Account not found")
  // A changed password should end the sessions that were opened with the old one.
  await revokeStaffSessions(db, userId)
}

/** Clears TOTP so the next sign-in walks through enrolment again (lost phone). */
export async function resetStaffTwoFactor(db: Db, userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(twoFactor).where(eq(twoFactor.userId, userId))
    await tx
      .update(user)
      .set({ twoFactorEnabled: false, updatedAt: new Date() })
      .where(eq(user.id, userId))
  })
  await revokeStaffSessions(db, userId)
}
