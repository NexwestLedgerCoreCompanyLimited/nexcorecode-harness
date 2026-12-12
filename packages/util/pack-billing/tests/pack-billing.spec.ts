// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

import { generateKeyPairSync, type KeyObject } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import type { TrustedKey } from '@nexcorecode/harness-pack-entitlement'
import {
  BillingError,
  collectLicense,
  startCheckout,
  type BillingProvider,
  type CheckoutRequest,
} from '../src/index.ts'
import { createFakeBillingProvider } from '../src/testing.ts'

function keyPair(keyId: string): { key: TrustedKey; privateKey: KeyObject } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  return { key: { keyId, publicKey: String(publicKey.export({ format: 'jwk' }).x) }, privateKey }
}

const issuer = keyPair('issuer-test')
const stranger = keyPair('stranger')
const NOW = new Date('2026-12-11T00:00:00Z')
const REQUEST: CheckoutRequest = { entitlement: 'pack-design', licensee: 'org_acme' }
const HOSTS = ['checkout.invalid']
const VERIFY = { trustedKeys: [issuer.key], now: NOW, graceMs: 0, clockSkewMs: 60_000 }

function fake(signer = issuer) {
  return createFakeBillingProvider({ issuer: { keyId: signer.key.keyId, privateKey: signer.privateKey }, now: () => NOW })
}

function provider(overrides: Partial<BillingProvider>): BillingProvider {
  return { ...fake(), ...overrides, name: 'stub' }
}

async function message(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    expect(error).toBeInstanceOf(BillingError)
    return (error as BillingError).message
  }
  throw new Error('expected a BillingError')
}

describe('startCheckout and collectLicense with the fake provider', () => {
  it('goes from checkout to a pending license to a checked, importable license', async () => {
    const billing = fake()
    const link = await startCheckout(billing, REQUEST, { allowedHosts: HOSTS, now: NOW })
    expect(link).toEqual({ checkoutId: 'chk_1', url: 'https://checkout.invalid/pay/chk_1', expiresAt: new Date('2026-12-12T00:00:00Z') })
    expect(billing.requests).toEqual([REQUEST])
    expect(await collectLicense(billing, link.checkoutId, REQUEST, VERIFY)).toEqual({ status: 'pending' })
    billing.pay(link.checkoutId)
    const first = await collectLicense(billing, link.checkoutId, REQUEST, VERIFY)
    expect(first).toMatchObject({ status: 'delivered', license: { licenseId: 'lic_chk_1', licensee: 'org_acme', entitlements: ['pack-design'] } })
    const again = await collectLicense(billing, link.checkoutId, REQUEST, VERIFY)
    expect(again).toEqual(first)
  })

  it('reports a failed delivery', async () => {
    const billing = fake()
    const { checkoutId } = await startCheckout(billing, REQUEST, { allowedHosts: HOSTS, now: NOW })
    billing.fail(checkoutId, 'card declined')
    expect(await message(collectLicense(billing, checkoutId, REQUEST, VERIFY))).toBe('fake could not deliver the license: card declined')
  })
})

describe('startCheckout', () => {
  it.each([
    [{ entitlement: 'Pack Design', licensee: 'org_acme' }, 'is not an entitlement id'],
    [{ entitlement: 'pack-design', licensee: '' }, 'licensee must be an account id'],
    [{ entitlement: 'pack-design', licensee: 'org acme' }, 'licensee must be an account id'],
  ])('refuses the request %j before calling the provider', async (request, text) => {
    const billing = fake()
    expect(await message(startCheckout(billing, request, { allowedHosts: HOSTS, now: NOW }))).toContain(text)
    expect(billing.requests).toEqual([])
  })

  it.each([
    ['http://checkout.invalid/pay', 'not a plain https link'],
    ['https://user@checkout.invalid/pay', 'not a plain https link'],
    ['https://checkout.invalid:8443/pay', 'not a plain https link'],
    ['https://evil.example/pay', 'on evil.example, which is not an allowed checkout host'],
    ['https://checkout.invalid.evil.example/pay', 'which is not an allowed checkout host'],
    ['not a url', 'not a URL'],
  ])('refuses the checkout link %s', async (url, text) => {
    const stub = provider({ createCheckout: async () => ({ checkoutId: 'chk_9', url, expiresAt: new Date('2027-01-01') }) })
    expect(await message(startCheckout(stub, REQUEST, { allowedHosts: HOSTS, now: NOW }))).toContain(text)
  })

  it('refuses an expired link and a link without an id', async () => {
    const expired = provider({ createCheckout: async () => ({ checkoutId: 'chk_9', url: 'https://checkout.invalid/x', expiresAt: NOW }) })
    expect(await message(startCheckout(expired, REQUEST, { allowedHosts: HOSTS, now: NOW }))).toContain('already expired')
    const noId = provider({ createCheckout: async () => ({ checkoutId: '', url: 'https://checkout.invalid/x', expiresAt: new Date('2027-01-01') }) })
    expect(await message(startCheckout(noId, REQUEST, { allowedHosts: HOSTS, now: NOW }))).toContain('without a usable id')
  })

  it('wraps a provider error and stops waiting after the timeout, aborting the call', async () => {
    const broken = provider({ createCheckout: async () => { throw new Error('connection reset') } })
    expect(await message(startCheckout(broken, REQUEST, { allowedHosts: HOSTS, now: NOW }))).toBe('stub could not create a checkout: connection reset')
    const thrower = provider({ createCheckout: async () => { throw 'offline' } })
    expect(await message(startCheckout(thrower, REQUEST, { allowedHosts: HOSTS, now: NOW }))).toBe('stub could not create a checkout: offline')
    let aborted = false
    const slow = provider({
      createCheckout: async (_request, { signal }) => new Promise((_resolve) => {
        signal.addEventListener('abort', () => { aborted = true })
      }),
    })
    expect(await message(startCheckout(slow, REQUEST, { allowedHosts: HOSTS, now: NOW, timeoutMs: 10 }))).toBe('stub did not create a checkout within 10 ms')
    expect(aborted).toBe(true)
  })
})

describe('collectLicense', () => {
  async function paid(billing = fake()): Promise<string> {
    const { checkoutId } = await startCheckout(billing, REQUEST, { allowedHosts: HOSTS, now: NOW })
    billing.pay(checkoutId)
    const delivered = await billing.fetchLicense(checkoutId, { signal: new AbortController().signal })
    if (delivered.status !== 'delivered') throw new Error('not delivered')
    return delivered.licenseText
  }

  function delivering(licenseText: string): BillingProvider {
    return provider({ fetchLicense: async () => ({ status: 'delivered', licenseText }) })
  }

  it('refuses a license signed by a key the caller does not trust', async () => {
    const text = await paid(fake(stranger))
    expect(await message(collectLicense(delivering(text), 'chk_1', REQUEST, VERIFY))).toContain('was rejected (unknown-key)')
  })

  it('refuses a license for someone else or for another entitlement', async () => {
    const text = await paid()
    expect(await message(collectLicense(delivering(text), 'chk_1', { ...REQUEST, licensee: 'org_other' }, VERIFY)))
      .toContain('is for "org_acme", not "org_other"')
    expect(await message(collectLicense(delivering(text), 'chk_1', { ...REQUEST, entitlement: 'pack-video' }, VERIFY)))
      .toContain('does not grant "pack-video"')
  })

  it('refuses a license that is no longer active', async () => {
    const text = await paid()
    const later = { ...VERIFY, now: new Date('2027-02-01T00:00:00Z') }
    expect(await message(collectLicense(delivering(text), 'chk_1', REQUEST, later))).toContain('is not active (expired)')
  })

  it('refuses a delivery state it does not know', async () => {
    const odd = provider({ fetchLicense: async () => ({ status: 'refunded' }) as never })
    expect(await message(collectLicense(odd, 'chk_1', REQUEST, VERIFY))).toContain('unknown delivery state')
  })
})

describe('createFakeBillingProvider', () => {
  it('uses the real clock when no clock is given', async () => {
    const billing = createFakeBillingProvider({ issuer: { keyId: issuer.key.keyId, privateKey: issuer.privateKey } })
    const link = await startCheckout(billing, REQUEST, { allowedHosts: HOSTS })
    expect(link.expiresAt.getTime()).toBeGreaterThan(Date.now())
  })

  it('fails a delivery for a checkout it never created and refuses to pay or fail one', async () => {
    const billing = fake()
    expect(await billing.fetchLicense('chk_404', { signal: new AbortController().signal })).toEqual({ status: 'failed', reason: 'no checkout chk_404' })
    expect(() => { billing.pay('chk_404') }).toThrow('no checkout chk_404')
    expect(() => { billing.fail('chk_404', 'declined') }).toThrow('no checkout chk_404')
  })
})
