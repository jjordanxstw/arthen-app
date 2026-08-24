"use client"

import { useEffect, useState } from "react"
import { cx } from "./button"

export interface ToastMessage {
  id: number
  text: string
  tone: "success" | "error" | "info"
}

type Listener = (toast: ToastMessage) => void
const listeners = new Set<Listener>()
let nextId = 1

/** Fire-and-forget notification; render <Toaster/> once near the app root. */
export function toast(text: string, tone: ToastMessage["tone"] = "success"): void {
  const message: ToastMessage = { id: nextId++, text, tone }
  for (const listener of listeners) listener(message)
}

export function Toaster({ duration = 4000 }: { duration?: number }) {
  const [messages, setMessages] = useState<ToastMessage[]>([])

  useEffect(() => {
    const listener: Listener = (message) => {
      setMessages((current) => [...current, message])
      setTimeout(() => {
        setMessages((current) => current.filter((m) => m.id !== message.id))
      }, duration)
    }
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [duration])

  return (
    <div className="ui-toaster">
      {messages.map((message) => (
        <output
          key={message.id}
          className={cx("ui-toast", `ui-toast--${message.tone}`)}
          role={message.tone === "error" ? "alert" : "status"}
        >
          {message.text}
        </output>
      ))}
    </div>
  )
}
