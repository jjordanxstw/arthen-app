import { GateSection } from "@/components/gate/GateContent"
import { fetchHome } from "@/lib/api"

/**
 * The cover is the gate and nothing else — one screen, the way a game opens on
 * its menu. The other home sections still exist as components and still have
 * their admin editors; they are simply not placed on this route.
 */
export default async function HomePage() {
  const { sections } = await fetchHome()
  const gate = sections.find((section) => section.type === "gate")
  if (gate?.type !== "gate") return null
  return <GateSection content={gate.content} />
}
