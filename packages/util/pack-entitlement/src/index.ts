// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

/**
 * Offline verification of signed NexCore Pack license files, and the
 * entitlement decision a Pack loader makes from them.
 *
 * A license file is a small JSON document: the license payload as
 * base64url-encoded JSON bytes, an Ed25519 signature over exactly those bytes,
 * and the id of the issuer key that made the signature. Signing the encoded
 * bytes, not a re-serialized object, keeps verification independent of JSON
 * key order and whitespace.
 *
 * Nothing here gates the free core: callers ask for an entitlement only when a
 * paid Pack declares one.
 *
 * @module @nexcorecode/harness-pack-entitlement
 */

import { createPublicKey, verify, type KeyObject } from 'node:crypto'

/** The only license file format this package reads. */
export const LICENSE_FILE_FORMAT = 1

/** Upper bound on a license file's text, in UTF-16 code units, checked before parsing. */
export const MAX_LICENSE_FILE_LENGTH = 64 * 1024

/** The signed claims of one license. */
export interface LicensePayload {
  /** Issuer-assigned id of this license, shown in diagnostics. */
  licenseId: string
  /** Who the license is for, as the issuer names them (an account or organization id). */
  licensee: string
  /** Entitlement ids the license grants, such as `pack-design`; unique and non-empty. */
  entitlements: readonly string[]
  /** When the issuer signed the license. */
  issuedAt: Date
  /** When the license stops being active; the caller's grace period starts here. */
  expiresAt: Date
}

/** An issuer public key the caller trusts. */
export interface TrustedKey {
  /** Id that license files name in `keyId`. */
  keyId: string
  /** The raw 32-byte Ed25519 public key, base64url-encoded. */
  publicKey: string
}

/** Inputs every verification needs; none has a default, because each is a policy of the caller. */
export interface VerifyLicenseOptions {
  /** Issuer keys to accept. A license signed by any other key is rejected. */
  trustedKeys: readonly TrustedKey[]
  /** The current time. */
  now: Date
  /** How long, in milliseconds, an expired license keeps its entitlements while it waits for a refresh. */
  graceMs: number
  /** How far, in milliseconds, `issuedAt` may lie in the future before the license is rejected. */
  clockSkewMs: number
}

/** Why a license file was rejected before its dates were considered. */
export type LicenseRejectionReason =
  | 'too-large'
  | 'malformed'
  | 'unsupported-format'
  | 'unknown-key'
  | 'bad-signature'
  | 'not-yet-valid'

/** The result of verifying one license file. */
export type LicenseVerdict =
  | { status: 'active'; license: LicensePayload }
  | { status: 'grace'; license: LicensePayload; graceEndsAt: Date }
  | { status: 'expired'; license: LicensePayload; graceEndedAt: Date }
  | { status: 'rejected'; reason: LicenseRejectionReason; detail: string }

/** A loader's decision for one entitlement; a grant from a license in its grace period carries the end of that period. */
export type EntitlementDecision =
  | { granted: true; licenseId: string; inGrace: false }
  | { granted: true; licenseId: string; inGrace: true; graceEndsAt: Date }
  | { granted: false; message: string }

/**
 * Verify one license file's text.
 *
 * Checks, in order: size, JSON shape, format, issuer key, signature, payload
 * shape, then dates. A license is `active` until `expiresAt`, in `grace` for
 * `graceMs` after it, and `expired` afterwards.
 * @param text - The license file's contents.
 * @param options - Trusted keys, clock and policy windows.
 * @returns The verdict; a bad license file never throws.
 * @throws {TypeError} When a trusted key, the clock or a policy window is invalid.
 */
export function verifyLicenseFile(text: string, options: VerifyLicenseOptions): LicenseVerdict {
  assertPolicy(options)
  if (text.length > MAX_LICENSE_FILE_LENGTH) {
    return reject('too-large', `the file is longer than ${String(MAX_LICENSE_FILE_LENGTH)} characters`)
  }
  let document: unknown
  try {
    document = JSON.parse(text)
  } catch {
    return reject('malformed', 'the file is not JSON')
  }
  if (!isRecord(document)) return reject('malformed', 'the file is not a JSON object')
  if (document.format !== LICENSE_FILE_FORMAT) {
    const found = document.format === undefined ? 'missing' : JSON.stringify(document.format)
    return reject('unsupported-format', `format ${found} is not ${String(LICENSE_FILE_FORMAT)}`)
  }
  const { keyId, payload, signature } = document
  if (typeof keyId !== 'string' || typeof payload !== 'string' || typeof signature !== 'string') {
    return reject('malformed', 'keyId, payload and signature must be strings')
  }
  const trusted = options.trustedKeys.find(key => key.keyId === keyId)
  if (!trusted) return reject('unknown-key', `key "${keyId}" is not a trusted issuer key`)
  const payloadBytes = decodeBase64Url(payload)
  const signatureBytes = decodeBase64Url(signature)
  if (!payloadBytes || !signatureBytes) return reject('malformed', 'payload and signature must be base64url')
  if (!verify(null, payloadBytes, ed25519PublicKey(trusted), signatureBytes)) {
    return reject('bad-signature', `the signature does not match key "${keyId}"`)
  }
  const license = parsePayload(payloadBytes)
  if (typeof license === 'string') return reject('malformed', license)
  const now = options.now.getTime()
  if (license.issuedAt.getTime() - options.clockSkewMs > now) {
    return reject('not-yet-valid', `issued at ${license.issuedAt.toISOString()}, after the current time`)
  }
  const expiresAt = license.expiresAt.getTime()
  if (now < expiresAt) return { status: 'active', license }
  const graceEnds = new Date(expiresAt + options.graceMs)
  if (now < graceEnds.getTime()) return { status: 'grace', license, graceEndsAt: graceEnds }
  return { status: 'expired', license, graceEndedAt: graceEnds }
}

/**
 * Decide whether any verified license grants an entitlement.
 *
 * An `active` license wins over one in `grace`. A refusal names the Pack, the
 * entitlement and what was wrong with each license file, followed by the
 * caller's remedy, so the user knows what to do next.
 * @param verdicts - One verdict per installed license file, in any order.
 * @param request - The Pack asking, the entitlement it needs, and the remedy text to append on refusal.
 * @param request.pack - Display name of the Pack, such as `@nexcorecode/pack-design`.
 * @param request.entitlement - The entitlement id the Pack declares.
 * @param request.remedy - One sentence telling the user how to get or install a license.
 * @returns The decision.
 */
export function decideEntitlement(
  verdicts: readonly LicenseVerdict[],
  request: { pack: string; entitlement: string; remedy: string },
): EntitlementDecision {
  let graceMatch: { license: LicensePayload; graceEndsAt: Date } | undefined
  for (const verdict of verdicts) {
    if (verdict.status === 'rejected' || verdict.status === 'expired') continue
    if (!verdict.license.entitlements.includes(request.entitlement)) continue
    if (verdict.status === 'active') return { granted: true, licenseId: verdict.license.licenseId, inGrace: false }
    graceMatch ??= verdict
  }
  if (graceMatch) return { granted: true, licenseId: graceMatch.license.licenseId, inGrace: true, graceEndsAt: graceMatch.graceEndsAt }
  return { granted: false, message: refusal(verdicts, request) }
}

function refusal(
  verdicts: readonly LicenseVerdict[],
  request: { pack: string; entitlement: string; remedy: string },
): string {
  const lead = `${request.pack} needs the "${request.entitlement}" entitlement`
  const findings = verdicts.map((verdict) => {
    switch (verdict.status) {
      case 'rejected':
        return `a license file was rejected (${verdict.reason}: ${verdict.detail})`
      case 'expired':
        return verdict.license.entitlements.includes(request.entitlement)
          ? `license ${verdict.license.licenseId} expired on ${verdict.license.expiresAt.toISOString()}`
          : `license ${verdict.license.licenseId} does not include it`
      default:
        return `license ${verdict.license.licenseId} does not include it`
    }
  })
  const why = findings.length === 0 ? 'no license is installed' : findings.join('; ')
  return `${lead}, but ${why}. ${request.remedy}`
}

function parsePayload(bytes: Uint8Array): LicensePayload | string {
  let value: unknown
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    return 'the payload is not UTF-8 JSON'
  }
  if (!isRecord(value)) return 'the payload is not a JSON object'
  const { licenseId, licensee, entitlements, issuedAt, expiresAt } = value
  if (!isNonEmptyString(licenseId)) return 'licenseId must be a non-empty string'
  if (!isNonEmptyString(licensee)) return 'licensee must be a non-empty string'
  if (!Array.isArray(entitlements) || entitlements.length === 0 || !entitlements.every(isNonEmptyString)) {
    return 'entitlements must be a non-empty array of non-empty strings'
  }
  if (new Set(entitlements).size !== entitlements.length) return 'entitlements must not repeat'
  const issued = parseTimestamp(issuedAt)
  const expires = parseTimestamp(expiresAt)
  if (!issued || !expires) return 'issuedAt and expiresAt must be ISO 8601 timestamps with a time zone'
  if (expires.getTime() <= issued.getTime()) return 'expiresAt must be after issuedAt'
  return { licenseId, licensee, entitlements: [...entitlements], issuedAt: issued, expiresAt: expires }
}

/** Accept only full ISO 8601 date-times with an explicit zone, so a license means the same instant everywhere. */
function parseTimestamp(value: unknown): Date | undefined {
  if (typeof value !== 'string') return undefined
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date
}

function ed25519PublicKey(key: TrustedKey): KeyObject {
  return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: key.publicKey }, format: 'jwk' })
}

function decodeBase64Url(value: string): Uint8Array | undefined {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return undefined
  return Buffer.from(value, 'base64url')
}

function assertPolicy(options: VerifyLicenseOptions): void {
  for (const key of options.trustedKeys) {
    const raw = decodeBase64Url(key.publicKey)
    if (raw?.length !== 32) throw new TypeError(`trusted key "${key.keyId}" is not a base64url 32-byte Ed25519 public key`)
  }
  if (!Number.isFinite(options.now.getTime())) throw new TypeError('now must be a valid date')
  if (!(options.graceMs >= 0) || !Number.isFinite(options.graceMs)) throw new TypeError('graceMs must be a finite number of milliseconds, 0 or more')
  if (!(options.clockSkewMs >= 0) || !Number.isFinite(options.clockSkewMs)) throw new TypeError('clockSkewMs must be a finite number of milliseconds, 0 or more')
}

function reject(reason: LicenseRejectionReason, detail: string): LicenseVerdict {
  return { status: 'rejected', reason, detail }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}
