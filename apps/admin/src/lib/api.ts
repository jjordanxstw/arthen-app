import type { ErrorEnvelope } from "@arthen/contracts"

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8787"

export class ApiError extends Error {
  readonly code: string
  readonly details: unknown
  constructor(code: string, message: string, details?: unknown) {
    super(message)
    this.name = "ApiError"
    this.code = code
    this.details = details
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    credentials: "include",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    const envelope = (await res.json().catch(() => null)) as ErrorEnvelope | null
    throw new ApiError(
      envelope?.error.code ?? "INTERNAL",
      envelope?.error.message ?? `Request failed (${res.status})`,
      envelope?.error.details,
    )
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body),
  del: <T>(path: string) => request<T>("DELETE", path),
}

/** Direct binary PUT to a presigned URL (media + packed photos). */
export async function putFile(url: string, file: File): Promise<void> {
  const res = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": file.type || "application/octet-stream" },
    body: file,
  })
  if (!res.ok) throw new Error(`Upload failed (${res.status})`)
}

/** Authenticated binary GET → object URL (slip viewer). Caller revokes. */
export async function fetchBlobUrl(path: string): Promise<string> {
  const res = await fetch(`${API_URL}${path}`, { credentials: "include" })
  if (!res.ok) throw new ApiError("INTERNAL", `Load failed (${res.status})`)
  return URL.createObjectURL(await res.blob())
}

/** CSV downloads need the session cookie, so fetch → blob → anchor. */
export async function downloadCsv(path: string, filename: string): Promise<void> {
  const res = await fetch(`${API_URL}${path}`, { credentials: "include" })
  if (!res.ok) throw new ApiError("INTERNAL", `Export failed (${res.status})`)
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
