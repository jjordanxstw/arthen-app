import Link from "next/link"
import { copy } from "@/copy"

export default function NotFound() {
  return (
    <div className="sf-container sf-page sf-state" data-hook="not-found">
      <h1>{copy.errors.notFoundTitle}</h1>
      <p>{copy.errors.notFoundBody}</p>
      <Link href="/" className="ui-button ui-button--secondary ui-button--base">
        {copy.errors.backHome}
      </Link>
    </div>
  )
}
