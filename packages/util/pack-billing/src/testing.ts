// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

/**
 * In-memory billing provider for tests. It charges nothing and contacts no
 * one: a test marks a checkout paid, and the fake then signs a license with a
 * key the test supplies.
 *
 * @module @nexcorecode/harness-pack-billing/src/testing.ts
 */

import { sign, type KeyObject } from 'node:crypto'
import type { BillingProvider, CheckoutLink, CheckoutRequest, LicenseDelivery } from './index.ts'

/** Settings for {@link createFakeBillingProvider}. */
export interface FakeBillingOptions {
  /** Key that signs delivered licenses; use a key generated in the test. */
  issuer: { keyId: string; privateKey: KeyObject }
  /** The current time; defaults to the system clock. */
  now?: () => Date
  /** How long a delivered license stays active; defaults to 30 days. */
  licenseDays?: number
  /** Host of the fake checkout page; defaults to `checkout.invalid`. */
  host?: string
}

/** The fake provider plus controls a test uses to move a checkout along. */
export interface FakeBillingProvider extends BillingProvider {
  /**
   * Mark a checkout paid, so the next fetch delivers a signed license.
   * @param checkoutId - The checkout to mark.
   */
  pay(checkoutId: string): void
  /**
   * Make a checkout's delivery fail.
   * @param checkoutId - The checkout to fail.
   * @param reason - Text the provider reports.
   */
  fail(checkoutId: string, reason: string): void
  /** Every checkout request received, in order. */
  readonly requests: readonly CheckoutRequest[]
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Create an in-memory billing provider for tests.
 * @param options - Signing key, clock, license length and checkout host.
 * @returns The fake provider.
 */
export function createFakeBillingProvider(options: FakeBillingOptions): FakeBillingProvider {
  const now = options.now ?? (() => new Date())
  const host = options.host ?? 'checkout.invalid'
  const requests: CheckoutRequest[] = []
  const checkouts = new Map<string, { request: CheckoutRequest; state: 'open' | 'paid' | 'failed'; reason: string; license?: string }>()
  function delivery(checkoutId: string): LicenseDelivery {
    const checkout = checkouts.get(checkoutId)
    if (checkout === undefined) return { status: 'failed', reason: `no checkout ${checkoutId}` }
    if (checkout.state === 'failed') return { status: 'failed', reason: checkout.reason }
    if (checkout.state === 'open') return { status: 'pending' }
    checkout.license ??= signLicense(options, checkoutId, checkout.request, now())
    return { status: 'delivered', licenseText: checkout.license }
  }
  return {
    name: 'fake',
    requests,
    createCheckout(request): Promise<CheckoutLink> {
      requests.push(request)
      const checkoutId = `chk_${String(checkouts.size + 1)}`
      checkouts.set(checkoutId, { request, state: 'open', reason: '' })
      return Promise.resolve({ checkoutId, url: `https://${host}/pay/${checkoutId}`, expiresAt: new Date(now().getTime() + DAY_MS) })
    },
    fetchLicense(checkoutId): Promise<LicenseDelivery> {
      return Promise.resolve(delivery(checkoutId))
    },
    pay(checkoutId) {
      const checkout = checkouts.get(checkoutId)
      if (checkout === undefined) throw new Error(`no checkout ${checkoutId}`)
      checkout.state = 'paid'
    },
    fail(checkoutId, reason) {
      const checkout = checkouts.get(checkoutId)
      if (checkout === undefined) throw new Error(`no checkout ${checkoutId}`)
      checkout.state = 'failed'
      checkout.reason = reason
    },
  }
}

function signLicense(options: FakeBillingOptions, checkoutId: string, request: CheckoutRequest, issuedAt: Date): string {
  const expiresAt = new Date(issuedAt.getTime() + (options.licenseDays ?? 30) * DAY_MS)
  const bytes = Buffer.from(JSON.stringify({
    licenseId: `lic_${checkoutId}`,
    licensee: request.licensee,
    entitlements: [request.entitlement],
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  }))
  return JSON.stringify({
    format: 1,
    keyId: options.issuer.keyId,
    payload: bytes.toString('base64url'),
    signature: sign(null, bytes, options.issuer.privateKey).toString('base64url'),
  })
}
