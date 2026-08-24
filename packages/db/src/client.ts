import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as schema from "./schema"

export interface CreateDbOptions {
  /** Connection cap. Keep small in Workers (Hyperdrive pools upstream). */
  max?: number
}

export function createDb(connectionString: string, options: CreateDbOptions = {}) {
  const sql = postgres(connectionString, {
    max: options.max ?? 5,
    // Safe under Hyperdrive's transaction-mode pooling.
    prepare: false,
    // Workers have no long-lived process; don't keep idle connections around.
    idle_timeout: 20,
    connect_timeout: 10,
  })
  return drizzle(sql, { schema, casing: "snake_case" })
}

export type Db = ReturnType<typeof createDb>
export type DbTransaction = Parameters<Parameters<Db["transaction"]>[0]>[0]
/** Anything you can run queries on — a live connection or an open transaction. */
export type DbLike = Db | DbTransaction
