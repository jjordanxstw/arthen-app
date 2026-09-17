import type { Traffic } from "@arthen/contracts"
import type { Config } from "./env"

/**
 * Visitors and pageviews from Cloudflare Web Analytics.
 *
 * The one traffic source that does not cost a database write. A first-party
 * events table would mean an INSERT per pageview, and every INSERT wakes the
 * Neon compute for another five minutes — which is the cost Phase 0 went to
 * some trouble to remove. This is free, cookieless, and lives entirely
 * outside Postgres.
 *
 * Every failure path returns null rather than throwing: an unconfigured or
 * unreachable analytics API must never take the revenue charts down with it.
 */

const ENDPOINT = "https://api.cloudflare.com/client/v4/graphql"

const QUERY = `
query Traffic($accountTag: String!, $siteTag: String!, $start: Time!, $end: Time!) {
  viewer {
    accounts(filter: { accountTag: $accountTag }) {
      totals: rumPageloadEventsAdaptiveGroups(
        filter: { siteTag: $siteTag, datetime_geq: $start, datetime_lt: $end }
        limit: 1
      ) {
        count
        uniq { uniques }
      }
      daily: rumPageloadEventsAdaptiveGroups(
        filter: { siteTag: $siteTag, datetime_geq: $start, datetime_lt: $end }
        orderBy: [date_ASC]
        limit: 400
      ) {
        count
        uniq { uniques }
        dimensions { date }
      }
      pages: rumPageloadEventsAdaptiveGroups(
        filter: { siteTag: $siteTag, datetime_geq: $start, datetime_lt: $end }
        orderBy: [count_DESC]
        limit: 15
      ) {
        count
        dimensions { requestPath }
      }
      referrers: rumPageloadEventsAdaptiveGroups(
        filter: { siteTag: $siteTag, datetime_geq: $start, datetime_lt: $end }
        orderBy: [count_DESC]
        limit: 15
      ) {
        count
        dimensions { refererHost }
      }
      countries: rumPageloadEventsAdaptiveGroups(
        filter: { siteTag: $siteTag, datetime_geq: $start, datetime_lt: $end }
        orderBy: [count_DESC]
        limit: 15
      ) {
        count
        dimensions { countryName }
      }
    }
  }
}`

interface Group {
  count?: number
  uniq?: { uniques?: number }
  dimensions?: {
    date?: string
    requestPath?: string
    refererHost?: string
    countryName?: string
  }
}

interface GraphQlResponse {
  data?: { viewer?: { accounts?: Array<Record<string, Group[]>> } }
  errors?: Array<{ message: string }>
}

export function trafficConfigured(config: Config): boolean {
  return Boolean(config.CF_ACCOUNT_ID && config.CF_ANALYTICS_TOKEN && config.CF_ANALYTICS_SITE_TAG)
}

export async function fetchTraffic(
  config: Config,
  range: { from: Date; to: Date },
): Promise<Traffic | null> {
  if (!trafficConfigured(config)) return null

  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.CF_ANALYTICS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: QUERY,
        variables: {
          accountTag: config.CF_ACCOUNT_ID,
          siteTag: config.CF_ANALYTICS_SITE_TAG,
          start: range.from.toISOString(),
          end: range.to.toISOString(),
        },
      }),
    })
    if (!res.ok) {
      console.error(`cf-analytics: HTTP ${res.status}`)
      return null
    }
    const body = (await res.json()) as GraphQlResponse
    if (body.errors?.length) {
      console.error("cf-analytics:", body.errors.map((e) => e.message).join("; "))
      return null
    }
    const account = body.data?.viewer?.accounts?.[0]
    if (!account) return null

    const totals = account.totals?.[0]
    return {
      visitors: totals?.uniq?.uniques ?? 0,
      pageviews: totals?.count ?? 0,
      topPages: (account.pages ?? []).map((g) => ({
        path: g.dimensions?.requestPath ?? "/",
        views: g.count ?? 0,
      })),
      referrers: (account.referrers ?? [])
        // An empty referer host is direct traffic, which is not a referrer.
        .filter((g) => g.dimensions?.refererHost)
        .map((g) => ({ source: g.dimensions?.refererHost ?? "", visits: g.count ?? 0 })),
      countries: (account.countries ?? []).map((g) => ({
        code: g.dimensions?.countryName ?? "—",
        visits: g.count ?? 0,
      })),
      daily: (account.daily ?? []).map((g) => ({
        day: g.dimensions?.date ?? "",
        visitors: g.uniq?.uniques ?? 0,
        pageviews: g.count ?? 0,
      })),
    }
  } catch (error) {
    console.error("cf-analytics: request failed", error)
    return null
  }
}
