import { CircleAlert, CircleCheck, Info, X } from "lucide-react"
import { Toast as RadixToast } from "radix-ui"
import { useEffect, useState } from "react"
import { copy } from "@/copy"
import { cn } from "./cn"

export type ToastTone = "success" | "error" | "info"

export interface ToastMessage {
  id: number
  text: string
  tone: ToastTone
  description?: string
  /** One button, e.g. Undo. The toast stays longer when it has one. */
  action?: { label: string; onClick: () => void }
}

type Listener = (message: ToastMessage) => void
const listeners = new Set<Listener>()
let nextId = 1

/** Fire-and-forget notification; render `<Toaster/>` once near the app root. */
export function toast(
  text: string,
  tone: ToastTone = "success",
  description?: string,
  action?: ToastMessage["action"],
): void {
  const message: ToastMessage = { id: nextId++, text, tone, description, action }
  for (const listener of listeners) listener(message)
}

const ICONS = { success: CircleCheck, error: CircleAlert, info: Info } as const

export function Toaster() {
  const [messages, setMessages] = useState<ToastMessage[]>([])

  useEffect(() => {
    const listener: Listener = (message) => setMessages((current) => [...current, message])
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  const dismiss = (id: number) => setMessages((current) => current.filter((m) => m.id !== id))

  return (
    <RadixToast.Provider swipeDirection="right">
      {messages.map((message) => {
        const Icon = ICONS[message.tone]
        return (
          <RadixToast.Root
            key={message.id}
            className={cn("toast", `toast--${message.tone}`)}
            type={message.tone === "error" ? "foreground" : "background"}
            duration={message.tone === "error" || message.action ? 8000 : 4000}
            onOpenChange={(open) => {
              if (!open) dismiss(message.id)
            }}
          >
            <Icon className="toast__icon" aria-hidden="true" />
            <div className="toast__body">
              <RadixToast.Title className="toast__title">{message.text}</RadixToast.Title>
              {message.description ? (
                <RadixToast.Description className="toast__desc">
                  {message.description}
                </RadixToast.Description>
              ) : null}
            </div>
            {message.action ? (
              <RadixToast.Action altText={message.action.label} asChild>
                <button type="button" className="toast__action" onClick={message.action.onClick}>
                  {message.action.label}
                </button>
              </RadixToast.Action>
            ) : null}
            <RadixToast.Close className="toast__close" aria-label={copy.common.close}>
              <X />
            </RadixToast.Close>
          </RadixToast.Root>
        )
      })}
      <RadixToast.Viewport className="toaster" label={copy.common.notifications} />
    </RadixToast.Provider>
  )
}
