"use client"

import type { ReactNode } from "react"
import { useId, useState } from "react"
import { cx } from "./button"

export interface AccordionItem {
  id: string
  title: ReactNode
  content: ReactNode
}

export interface AccordionProps {
  items: AccordionItem[]
  /** One open at a time by default (spec §11.3 FAQ behaviour). */
  defaultOpenId?: string | null
  allowMultiple?: boolean
  className?: string
}

export function Accordion({
  items,
  defaultOpenId = null,
  allowMultiple = false,
  className,
}: AccordionProps) {
  const baseId = useId()
  const [openIds, setOpenIds] = useState<Set<string>>(
    () => new Set(defaultOpenId ? [defaultOpenId] : []),
  )

  const toggle = (id: string) => {
    setOpenIds((current) => {
      const next = new Set(allowMultiple ? current : [])
      if (current.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className={cx("ui-accordion", className)}>
      {items.map((item) => {
        const open = openIds.has(item.id)
        const headerId = `${baseId}-${item.id}-h`
        const panelId = `${baseId}-${item.id}-p`
        return (
          <div className="ui-accordion-item" key={item.id} data-open={open || undefined}>
            <h3 className="ui-accordion-heading">
              <button
                type="button"
                id={headerId}
                className="ui-accordion-trigger"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
              >
                <span>{item.title}</span>
                <svg
                  className="ui-accordion-chevron"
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
            </h3>
            <section
              id={panelId}
              aria-labelledby={headerId}
              className="ui-accordion-panel"
              hidden={!open}
            >
              <div className="ui-accordion-content">{item.content}</div>
            </section>
          </div>
        )
      })}
    </div>
  )
}
