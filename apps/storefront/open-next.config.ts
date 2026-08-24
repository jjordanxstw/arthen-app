import { defineCloudflareConfig } from "@opennextjs/cloudflare"

export default defineCloudflareConfig({
  // Defaults: no external incremental cache — pages render at the edge and the
  // API is the source of truth (admin edits appear immediately).
})
