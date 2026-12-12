// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

/**
 * Provider-neutral billing seam for paid NexCore Packs.
 *
 * A billing provider does two things here: it creates a checkout link for an
 * entitlement, and once the buyer has paid it delivers the signed license
 * file. This package defines that interface and checks what a provider
 * returns before anything reaches the user: a checkout link must be `https`
 * on a host the caller allows, and a delivered license must verify against a
 * trusted issuer key, belong to the buyer and grant the entitlement bought.
 * No live provider is included; the merchant of record is the owner's choice.
 *
 * @module @nexcorecode/harness-pack-billing
 */

import { isEntitlementId } from '@nexcorecode/harness-pack-manifest'
import {
  verifyLicenseFile,
  type LicensePayload,
  type TrustedKey,
} from '@nexcorecode/harness-pack-entitlement'

/** What the buyer is purchasing. */
export interface CheckoutRequest {
  /** Entitlement the license must grant, such as `pack-design`. */
  entitlement: string
  /** Account or organization id the license is issued to. */
  licensee: string
}

/** A checkout page the provider created. */
export interface CheckoutLink {
  /** Provider's id for this checkout, used to collect the license later. */
  checkoutId: string
  /** Page where the buyer pays. */
  url: string
  /** When the link stops working. */
  expiresAt: Date
}

/** The state of a checkout's license. */
export type LicenseDelivery =
  | { status: 'pending' }
  | { status: 'delivered'; licenseText: string }
  | { status: 'failed'; reason: string }

/** Options every provider call receives. */
export interface ProviderCallOptions {
  /** Aborts when the caller's timeout passes. */
  signal: AbortSignal
}

/** A merchant of record behind the seam. */
export interface BillingProvider {
  /** Short provider name for messages, such as `fake`. */
  readonly name: string
  /**
   * Create a checkout page for one entitlement.
   * @param request - What is being bought and for whom.
   * @param options - Abort signal.
   * @returns The checkout link.
   */
  createCheckout(request: CheckoutRequest, options: ProviderCallOptions): Promise<CheckoutLink>
  /**
   * Report whether a checkout's license is ready. Calling it again for a
   * delivered checkout returns the same license.
   * @param checkoutId - Id from {@link BillingProvider.createCheckout}.
   * @param options - Abort signal.
   * @returns The delivery state.
   */
  fetchLicense(checkoutId: string, options: ProviderCallOptions): Promise<LicenseDelivery>
}

/** Default time a provider call may take. */
export const DEFAULT_PROVIDER_TIMEOUT_MS = 15_000

/** Thrown when a provider's answer cannot be used; `message` says why. */
export class BillingError extends Error {
  /**
   * @param message - Why the answer was refused.
   * @param options - The underlying error, if any.
   */
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'BillingError'
  }
}

const LICENSEE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u
const MAX_URL_LENGTH = 2048

/**
 * Create a checkout and check the link the provider returns.
 * @param provider - The billing provider.
 * @param request - What is being bought and for whom.
 * @param options - Hosts a checkout page may be on, an optional timeout, and the clock.
 * @returns The checked link.
 * @throws {BillingError} For an invalid request, a provider failure or timeout,
 *   or a link that is not `https` on an allowed host or has already expired.
 */
export async function startCheckout(
  provider: BillingProvider,
  request: CheckoutRequest,
  options: { allowedHosts: readonly string[]; timeoutMs?: number; now?: Date },
): Promise<CheckoutLink> {
  checkRequest(request)
  const link = await call(provider, 'create a checkout', options.timeoutMs, signal => provider.createCheckout(request, { signal }))
  if (typeof link.checkoutId !== 'string' || link.checkoutId === '' || link.checkoutId.length > 256) {
    throw new BillingError(`${provider.name} returned a checkout without a usable id`)
  }
  checkCheckoutUrl(link.url, options.allowedHosts, provider.name)
  const now = options.now ?? new Date()
  if (!(link.expiresAt instanceof Date) || Number.isNaN(link.expiresAt.getTime()) || link.expiresAt <= now) {
    throw new BillingError(`${provider.name} returned a checkout link that has already expired`)
  }
  return { checkoutId: link.checkoutId, url: link.url, expiresAt: link.expiresAt }
}

/** A license that is ready to import. */
export interface CollectedLicense {
  /** The license file's text, to save as a license file. */
  licenseText: string
  license: LicensePayload
}

/**
 * Ask the provider for a checkout's license and check it before it is saved.
 * @param provider - The billing provider.
 * @param checkoutId - Id of the checkout the buyer paid.
 * @param request - What was bought and for whom; the license must match it.
 * @param options - Trusted issuer keys, the clock, grace and skew windows, and an optional timeout.
 * @returns `pending` while the provider has no license yet, or the checked license.
 * @throws {BillingError} For a provider failure or timeout, a failed delivery, or a license that
 *   does not verify, is not active, belongs to someone else or does not grant the entitlement.
 */
export async function collectLicense(
  provider: BillingProvider,
  checkoutId: string,
  request: CheckoutRequest,
  options: { trustedKeys: readonly TrustedKey[]; now: Date; graceMs: number; clockSkewMs: number; timeoutMs?: number },
): Promise<{ status: 'pending' } | ({ status: 'delivered' } & CollectedLicense)> {
  checkRequest(request)
  const delivery = await call(provider, 'deliver the license', options.timeoutMs, signal => provider.fetchLicense(checkoutId, { signal }))
  // A provider is outside code, so its answer is checked as unknown data.
  const answer: { status?: unknown; reason?: unknown; licenseText?: unknown } = delivery
  if (answer.status === 'pending') return { status: 'pending' }
  if (answer.status === 'failed') throw new BillingError(`${provider.name} could not deliver the license: ${String(answer.reason)}`)
  if (answer.status !== 'delivered' || typeof answer.licenseText !== 'string') {
    throw new BillingError(`${provider.name} returned an unknown delivery state`)
  }
  const licenseText = answer.licenseText
  const verdict = verifyLicenseFile(licenseText, options)
  if (verdict.status === 'rejected') {
    throw new BillingError(`the license from ${provider.name} was rejected (${verdict.reason}): ${verdict.detail}`)
  }
  if (verdict.status !== 'active') {
    throw new BillingError(`the license from ${provider.name} is not active (${verdict.status})`)
  }
  if (verdict.license.licensee !== request.licensee) {
    throw new BillingError(`the license from ${provider.name} is for "${verdict.license.licensee}", not "${request.licensee}"`)
  }
  if (!verdict.license.entitlements.includes(request.entitlement)) {
    throw new BillingError(`the license from ${provider.name} does not grant "${request.entitlement}"`)
  }
  return { status: 'delivered', licenseText, license: verdict.license }
}

function checkRequest(request: CheckoutRequest): void {
  if (!isEntitlementId(request.entitlement)) throw new BillingError(`"${String(request.entitlement)}" is not an entitlement id`)
  if (typeof request.licensee !== 'string' || !LICENSEE.test(request.licensee)) {
    throw new BillingError('the licensee must be an account id of letters, digits and . _ : -')
  }
}

function checkCheckoutUrl(value: unknown, allowedHosts: readonly string[], provider: string): void {
  if (typeof value !== 'string' || value.length > MAX_URL_LENGTH || !URL.canParse(value)) {
    throw new BillingError(`${provider} returned a checkout link that is not a URL`)
  }
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.port !== '') {
    throw new BillingError(`${provider} returned a checkout link that is not a plain https link`)
  }
  if (!allowedHosts.includes(url.hostname)) {
    throw new BillingError(`${provider} returned a checkout link on ${url.hostname}, which is not an allowed checkout host`)
  }
}

async function call<T>(
  provider: BillingProvider,
  what: string,
  timeoutMs: number | undefined,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const limit = timeoutMs ?? DEFAULT_PROVIDER_TIMEOUT_MS
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new BillingError(`${provider.name} did not ${what} within ${String(limit)} ms`))
    }, limit)
  })
  try {
    return await Promise.race([run(controller.signal), timeout])
  } catch (error) {
    if (error instanceof BillingError) throw error
    throw new BillingError(`${provider.name} could not ${what}: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
  } finally {
    clearTimeout(timer)
  }
}
