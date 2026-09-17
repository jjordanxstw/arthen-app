import { GateSection } from "@/components/gate/GateContent"
import { getSite } from "@/lib/site"

/**
 * The cover is the gate and nothing else — one screen, the way a game opens on
 * its menu.
 *
 * This used to fetch /v1/home and pick the one section out of ten that was
 * ever placed. The other nine types had renderers and admin editors that
 * nothing reached, so the builder went; the gate is now four fields on site
 * settings, which the layout already has in hand.
 */
export default async function HomePage() {
  const site = await getSite()
  return <GateSection cover={site.cover} />
}
