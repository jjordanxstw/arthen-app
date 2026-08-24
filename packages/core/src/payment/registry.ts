import { AppError } from "../errors"
import type { PaymentProvider } from "./provider"

/**
 * Providers are looked up by name at checkout and webhook time. Adding a card
 * provider later means registering one more instance here — order logic never
 * changes.
 */
export class PaymentRegistry {
  private readonly providers = new Map<string, PaymentProvider>()

  register(provider: PaymentProvider): this {
    this.providers.set(provider.name, provider)
    return this
  }

  find(name: string): PaymentProvider | null {
    return this.providers.get(name) ?? null
  }

  get(name: string): PaymentProvider {
    const provider = this.providers.get(name)
    if (!provider) throw new AppError("NOT_FOUND", `Unknown payment provider "${name}"`)
    return provider
  }

  names(): string[] {
    return [...this.providers.keys()]
  }
}
