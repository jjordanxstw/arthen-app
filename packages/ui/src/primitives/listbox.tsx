"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { cx } from "./button"

export interface ListboxOption {
  value: string
  label: string
}

/**
 * Pure keyboard transition for the select-only combobox pattern (APG).
 * Extracted from the component so the whole key map is unit-testable:
 * given the current state and a key, returns the next state plus whether
 * the active option commits. DOM focus stays on the trigger throughout —
 * the popup is navigated via aria-activedescendant.
 */
export interface ListboxKeyState {
  open: boolean
  activeIndex: number
}

export interface ListboxKeyResult extends ListboxKeyState {
  commit: boolean
  handled: boolean
}

export function listboxKeydown(
  state: ListboxKeyState,
  key: string,
  altKey: boolean,
  optionCount: number,
): ListboxKeyResult {
  const last = optionCount - 1
  const clamp = (index: number) => Math.min(Math.max(index, 0), last)
  const { open, activeIndex } = state

  if (optionCount === 0) return { open, activeIndex, commit: false, handled: false }

  if (!open) {
    switch (key) {
      case "ArrowDown":
      case "ArrowUp":
      case "Enter":
      case " ":
        return { open: true, activeIndex: clamp(activeIndex), commit: false, handled: true }
      case "Home":
        return { open: true, activeIndex: 0, commit: false, handled: true }
      case "End":
        return { open: true, activeIndex: last, commit: false, handled: true }
      default:
        return { open, activeIndex, commit: false, handled: false }
    }
  }

  switch (key) {
    case "ArrowDown":
      return altKey
        ? { open: false, activeIndex, commit: true, handled: true }
        : { open: true, activeIndex: clamp(activeIndex + 1), commit: false, handled: true }
    case "ArrowUp":
      return altKey
        ? { open: false, activeIndex, commit: true, handled: true }
        : { open: true, activeIndex: clamp(activeIndex - 1), commit: false, handled: true }
    case "Home":
      return { open: true, activeIndex: 0, commit: false, handled: true }
    case "End":
      return { open: true, activeIndex: last, commit: false, handled: true }
    case "Enter":
    case " ":
      return { open: false, activeIndex, commit: true, handled: true }
    case "Escape":
      return { open: false, activeIndex, commit: false, handled: true }
    case "Tab":
      // Commit the active option but let the browser move focus on.
      return { open: false, activeIndex, commit: true, handled: false }
    default:
      return { open, activeIndex, commit: false, handled: false }
  }
}

/** First option whose label starts with the buffer, searching forward from `from`. */
export function typeaheadIndex(options: ListboxOption[], buffer: string, from: number): number {
  const query = buffer.toLowerCase()
  if (query.length === 0) return -1
  const count = options.length
  // When the buffer is one repeated character, cycle through matches instead.
  const first = query.charAt(0)
  const cycling = query.length > 1 && query.split("").every((char) => char === first)
  const needle = cycling ? first : query
  const start = cycling || query.length === 1 ? from + 1 : from
  for (let step = 0; step < count; step += 1) {
    const index = (start + step) % count
    if (options[index]?.label.toLowerCase().startsWith(needle)) return index
  }
  return -1
}

export interface ListboxProps {
  id: string
  value: string
  options: ListboxOption[]
  onChange: (value: string) => void
  /** id of the visible label element (the trigger also announces the value). */
  labelledBy?: string
  disabled?: boolean
  className?: string
}

/**
 * Hand-rolled select-only combobox (no library): a button trigger with a
 * listbox popup, per the APG pattern. DOM focus never leaves the trigger;
 * the active option is conveyed via aria-activedescendant. Full keyboard
 * support lives in listboxKeydown/typeaheadIndex above.
 */
export function Listbox({
  id,
  value,
  options,
  onChange,
  labelledBy,
  disabled,
  className,
}: ListboxProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const typeahead = useRef({ buffer: "", at: 0 })

  const selectedIndex = useMemo(
    () =>
      Math.max(
        0,
        options.findIndex((option) => option.value === value),
      ),
    [options, value],
  )
  const selected = options[selectedIndex]
  const popupId = `${id}-popup`
  const optionId = (index: number) => `${id}-opt-${index}`

  const openPopup = (at: number) => {
    setActiveIndex(at)
    setOpen(true)
  }

  const apply = (result: { open: boolean; activeIndex: number; commit: boolean }) => {
    setActiveIndex(result.activeIndex)
    setOpen(result.open)
    const committed = options[result.activeIndex]
    if (result.commit && committed) onChange(committed.value)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const state = { open, activeIndex: open ? activeIndex : selectedIndex }

    // Printable characters: type-ahead (opens the popup when closed).
    if (event.key.length === 1 && event.key !== " " && !event.altKey && !event.metaKey) {
      const now = Date.now()
      const buffer =
        now - typeahead.current.at < 500 ? typeahead.current.buffer + event.key : event.key
      typeahead.current = { buffer, at: now }
      const match = typeaheadIndex(options, buffer, state.activeIndex)
      if (match >= 0) {
        if (open) setActiveIndex(match)
        else openPopup(match)
      }
      event.preventDefault()
      return
    }

    const result = listboxKeydown(state, event.key, event.altKey, options.length)
    if (result.handled) event.preventDefault()
    if (result.handled || result.commit) apply(result)
  }

  // Close on any pointer press outside the component.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", onPointerDown)
    return () => document.removeEventListener("pointerdown", onPointerDown)
  }, [open])

  // Keep the active option in view while navigating.
  useEffect(() => {
    if (!open) return
    popupRef.current
      ?.querySelector(`#${CSS.escape(optionId(activeIndex))}`)
      ?.scrollIntoView({ block: "nearest" })
  })

  return (
    <div className={cx("ui-listbox", className)} ref={rootRef}>
      <button
        type="button"
        id={id}
        className="ui-listbox-trigger"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={popupId}
        aria-labelledby={labelledBy ? `${labelledBy} ${id}` : undefined}
        aria-activedescendant={open ? optionId(activeIndex) : undefined}
        disabled={disabled}
        onKeyDown={onKeyDown}
        onClick={() => (open ? setOpen(false) : openPopup(selectedIndex))}
      >
        <span className="ui-listbox-value">{selected?.label ?? ""}</span>
        <svg
          className="ui-listbox-chevron"
          viewBox="0 0 20 20"
          width="16"
          height="16"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M5 7.5 10 12.5 15 7.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {open ? (
        // Generic elements + ARIA roles, exactly as the APG combobox example
        // builds it — options take clicks but never DOM focus (the trigger
        // keeps it and steers via aria-activedescendant).
        <div
          className="ui-listbox-popup"
          role="listbox"
          id={popupId}
          ref={popupRef}
          data-lenis-prevent
        >
          {options.map((option, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: all keyboard handling lives on the trigger (aria-activedescendant pattern)
            <div
              key={option.value}
              id={optionId(index)}
              role="option"
              tabIndex={-1}
              className="ui-listbox-option"
              aria-selected={option.value === value}
              data-active={index === activeIndex || undefined}
              onPointerMove={() => setActiveIndex(index)}
              onClick={() => {
                onChange(option.value)
                setOpen(false)
              }}
            >
              {option.label}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
