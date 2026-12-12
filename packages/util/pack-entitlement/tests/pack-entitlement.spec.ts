// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited
import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  MAX_LICENSE_FILE_LENGTH,
  decideEntitlement,
  verifyLicenseFile,
  type LicenseVerdict,
  type TrustedKey,
  type VerifyLicenseOptions,
} from '../src/index.ts'

const DAY = 24 * 60 * 60 * 1000

function issuer(keyId: string): { key: TrustedKey; privateKey: KeyObject } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const jwk = publicKey.export({ format: 'jwk' })
  return { key: { keyId, publicKey: String(jwk.x) }, privateKey }
}

const main = issuer('nexcore-2026')
const stranger = issuer('stranger')

function payload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    licenseId: 'lic_001',
    licensee: 'org_acme',
    entitlements: ['pack-design'],
    issuedAt: '2026-12-01T00:00:00Z',
    expiresAt: '2027-01-01T00:00:00Z',
    ...overrides,
  }
}

function licenseText(
  claims: unknown = payload(),
  signer: { key: TrustedKey; privateKey: KeyObject } = main,
  overrides: Record<string, unknown> = {},
): string {
  const bytes = Buffer.from(typeof claims === 'string' ? claims : JSON.stringify(claims))
  return JSON.stringify({
    format: 1,
    keyId: signer.key.keyId,
    payload: bytes.toString('base64url'),
    signature: sign(null, bytes, signer.privateKey).toString('base64url'),
    ...overrides,
  })
}

function options(now: string, overrides: Partial<VerifyLicenseOptions> = {}): VerifyLicenseOptions {
  return { trustedKeys: [main.key], now: new Date(now), graceMs: 7 * DAY, clockSkewMs: 5 * 60 * 1000, ...overrides }
}

describe('verifyLicenseFile', () => {
  it('accepts a license signed by a trusted key while it is current', () => {
    const verdict = verifyLicenseFile(licenseText(), options('2026-12-15T00:00:00Z'))
    expect(verdict).toMatchObject({ status: 'active', license: { licenseId: 'lic_001', licensee: 'org_acme', entitlements: ['pack-design'] } })
  })

  it('keeps entitlements through the grace period, then expires', () => {
    expect(verifyLicenseFile(licenseText(), options('2026-12-31T23:59:59.999Z')).status).toBe('active')
    const grace = verifyLicenseFile(licenseText(), options('2027-01-01T00:00:00Z'))
    expect(grace).toMatchObject({ status: 'grace', graceEndsAt: new Date('2027-01-08T00:00:00Z') })
    expect(verifyLicenseFile(licenseText(), options('2027-01-07T23:59:59.999Z')).status).toBe('grace')
    expect(verifyLicenseFile(licenseText(), options('2027-01-08T00:00:00Z'))).toMatchObject({
      status: 'expired',
      graceEndedAt: new Date('2027-01-08T00:00:00Z'),
    })
    expect(verifyLicenseFile(licenseText(), options('2027-01-01T00:00:00Z', { graceMs: 0 })).status).toBe('expired')
  })

  it('rejects a license issued in the future beyond the allowed clock skew', () => {
    expect(verifyLicenseFile(licenseText(), options('2026-11-30T23:56:00Z')).status).toBe('active')
    expect(verifyLicenseFile(licenseText(), options('2026-11-30T23:54:59Z'))).toMatchObject({ status: 'rejected', reason: 'not-yet-valid' })
  })

  it('rejects keys it does not trust and signatures that do not match', () => {
    expect(verifyLicenseFile(licenseText(payload(), stranger), options('2026-12-15T00:00:00Z'))).toMatchObject({ status: 'rejected', reason: 'unknown-key' })
    const forged = licenseText(payload(), stranger, { keyId: main.key.keyId })
    expect(verifyLicenseFile(forged, options('2026-12-15T00:00:00Z'))).toMatchObject({ status: 'rejected', reason: 'bad-signature' })
  })

  it('rejects a payload changed after signing', () => {
    const original = JSON.parse(licenseText()) as Record<string, string>
    const widened = Buffer.from(JSON.stringify(payload({ entitlements: ['pack-design', 'pack-slides'] }))).toString('base64url')
    const tampered = JSON.stringify({ ...original, payload: widened })
    expect(verifyLicenseFile(tampered, options('2026-12-15T00:00:00Z'))).toMatchObject({ status: 'rejected', reason: 'bad-signature' })
  })

  it('accepts any of several trusted keys, so issuers can rotate', () => {
    const rotated = options('2026-12-15T00:00:00Z', { trustedKeys: [main.key, stranger.key] })
    expect(verifyLicenseFile(licenseText(payload(), stranger), rotated).status).toBe('active')
  })

  it('rejects files that are not license files', () => {
    const now = options('2026-12-15T00:00:00Z')
    expect(verifyLicenseFile('not json', now)).toMatchObject({ reason: 'malformed' })
    expect(verifyLicenseFile('[]', now)).toMatchObject({ reason: 'malformed' })
    expect(verifyLicenseFile(licenseText(payload(), main, { format: 2 }), now)).toMatchObject({ reason: 'unsupported-format' })
    expect(verifyLicenseFile(JSON.stringify({ keyId: 'nexcore-2026', payload: 'x', signature: 'y' }), now)).toMatchObject({ reason: 'unsupported-format' })
    expect(verifyLicenseFile(licenseText(payload(), main, { signature: 7 }), now)).toMatchObject({ reason: 'malformed' })
    expect(verifyLicenseFile(licenseText(payload(), main, { payload: 'not base64url!' }), now)).toMatchObject({ reason: 'malformed' })
  })

  it('checks the size before parsing, at the exact limit', () => {
    const now = options('2026-12-15T00:00:00Z')
    const padded = (length: number) => licenseText().padEnd(length, ' ')
    expect(verifyLicenseFile(padded(MAX_LICENSE_FILE_LENGTH), now).status).toBe('active')
    expect(verifyLicenseFile(padded(MAX_LICENSE_FILE_LENGTH + 1), now)).toMatchObject({ status: 'rejected', reason: 'too-large' })
  })

  it.each([
    ['a missing license id', payload({ licenseId: '' })],
    ['a missing licensee', payload({ licensee: undefined })],
    ['a numeric timestamp', payload({ issuedAt: 1_764_547_200_000 })],
    ['an impossible calendar date', payload({ expiresAt: '2027-13-45T00:00:00Z' })],
    ['an empty entitlement list', payload({ entitlements: [] })],
    ['a repeated entitlement', payload({ entitlements: ['pack-design', 'pack-design'] })],
    ['a non-string entitlement', payload({ entitlements: ['pack-design', 3] })],
    ['a date without a time zone', payload({ expiresAt: '2027-01-01T00:00:00' })],
    ['a date-only timestamp', payload({ issuedAt: '2026-12-01' })],
    ['an expiry before issue', payload({ expiresAt: '2026-11-01T00:00:00Z' })],
    ['a payload that is not an object', ['pack-design']],
    ['a payload that is not JSON', 'pack-design'],
  ])('rejects a signed payload with %s', (_label, claims) => {
    expect(verifyLicenseFile(licenseText(claims), options('2026-12-15T00:00:00Z'))).toMatchObject({ status: 'rejected', reason: 'malformed' })
  })

  it('refuses invalid caller policy instead of guessing a default', () => {
    expect(() => verifyLicenseFile(licenseText(), options('2026-12-15T00:00:00Z', { graceMs: -1 }))).toThrow(TypeError)
    expect(() => verifyLicenseFile(licenseText(), options('2026-12-15T00:00:00Z', { clockSkewMs: Number.NaN }))).toThrow(TypeError)
    expect(() => verifyLicenseFile(licenseText(), options('not a date'))).toThrow(TypeError)
    expect(() => verifyLicenseFile(licenseText(), options('2026-12-15T00:00:00Z', { trustedKeys: [{ keyId: 'short', publicKey: 'AAAA' }] }))).toThrow(/short/)
  })
})

describe('decideEntitlement', () => {
  const request = { pack: '@nexcorecode/pack-design', entitlement: 'pack-design', remedy: 'Install a license that includes it.' }
  const verdictAt = (now: string, claims = payload()) => verifyLicenseFile(licenseText(claims), options(now))

  it('grants from an active license, preferring it over one in grace', () => {
    const graceLicense = verdictAt('2027-01-02T00:00:00Z', payload({ licenseId: 'lic_old' }))
    const activeLicense = verdictAt('2027-01-02T00:00:00Z', payload({ licenseId: 'lic_new', expiresAt: '2028-01-01T00:00:00Z' }))
    expect(decideEntitlement([graceLicense, activeLicense], request)).toEqual({ granted: true, licenseId: 'lic_new', inGrace: false })
    expect(decideEntitlement([graceLicense], request)).toEqual({ granted: true, licenseId: 'lic_old', inGrace: true, graceEndsAt: new Date('2027-01-08T00:00:00Z') })
  })

  it('refuses with a message that names the Pack, the entitlement, each finding and the remedy', () => {
    expect(decideEntitlement([], request)).toEqual({
      granted: false,
      message: '@nexcorecode/pack-design needs the "pack-design" entitlement, but no license is installed. Install a license that includes it.',
    })
    const verdicts: LicenseVerdict[] = [
      verdictAt('2027-02-01T00:00:00Z'),
      verdictAt('2026-12-15T00:00:00Z', payload({ licenseId: 'lic_slides', entitlements: ['pack-slides'] })),
      verdictAt('2027-02-01T00:00:00Z', payload({ licenseId: 'lic_video', entitlements: ['pack-video'] })),
      { status: 'rejected', reason: 'bad-signature', detail: 'the signature does not match key "nexcore-2026"' },
    ]
    expect(decideEntitlement(verdicts, request)).toEqual({
      granted: false,
      message: '@nexcorecode/pack-design needs the "pack-design" entitlement, but license lic_001 expired on 2027-01-01T00:00:00.000Z; '
        + 'license lic_slides does not include it; '
        + 'license lic_video does not include it; '
        + 'a license file was rejected (bad-signature: the signature does not match key "nexcore-2026"). Install a license that includes it.',
    })
  })
})
