import { Avatar as RadixAvatar } from "radix-ui"
import { cn } from "./cn"

/** Initials disc for a user (admins have no photo). */
export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/[@._\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("")
  return (
    <RadixAvatar.Root className={cn("avatar", className)}>
      <RadixAvatar.Fallback className="avatar__fallback" delayMs={0}>
        {initials || "?"}
      </RadixAvatar.Fallback>
    </RadixAvatar.Root>
  )
}
