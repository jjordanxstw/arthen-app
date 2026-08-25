import { createAuthClient } from "better-auth/react"
import { API_URL } from "./api"

export const authClient = createAuthClient({
  baseURL: `${API_URL}/v1/admin/auth`,
})

export const { useSession, signIn, signOut } = authClient
