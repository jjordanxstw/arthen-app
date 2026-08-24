import { HomeSection } from "@/components/home/sections"
import { fetchHome } from "@/lib/api"

export default async function HomePage() {
  const { sections } = await fetchHome()
  return (
    <div className="sf-home">
      {sections.map((section, index) => (
        <HomeSection key={section.id} section={section} index={index} />
      ))}
    </div>
  )
}
