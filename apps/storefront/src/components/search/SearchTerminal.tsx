"use client"

import { useEffect, useRef } from "react"
import { copy } from "@/copy"

/**
 * The archive's command line: a bare prompt on a hairline, nothing else.
 * Desktop pointers get the caret immediately. Submitting is the surrounding
 * <Form>'s job.
 */
export function SearchTerminal({ defaultValue }: { defaultValue: string }) {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches && input.value === "") {
      input.focus({ preventScroll: true })
    }
  }, [])

  return (
    <div className="sf-terminal-row">
      <span className="sf-terminal-prompt" aria-hidden="true">
        {">"}
      </span>
      <label className="ui-visually-hidden" htmlFor="search-q">
        {copy.search.title}
      </label>
      <input
        ref={inputRef}
        id="search-q"
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder={copy.search.placeholder}
        autoComplete="off"
        className="sf-terminal-input"
      />
      <button type="submit" className="sf-terminal-run">
        {copy.search.button}
      </button>
    </div>
  )
}
