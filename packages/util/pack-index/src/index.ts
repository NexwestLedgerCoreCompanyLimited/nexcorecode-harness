// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

/**
 * Signed NexCore Pack index, format 2.
 *
 * Format 2 is format 1 of the plugin market index plus Pack fields: the
 * publisher, the entitlement id and price display of a paid Pack, and per
 * version the requested permissions, the package integrity and eval results.
 * The index travels in a signed envelope: the index JSON as base64url bytes,
 * an Ed25519 signature over exactly those bytes, and the id of the index key
 * that made it. Nothing in the index is read before the signature checks.
 *
 * @module @nexcorecode/harness-pack-index
 */

import { createPublicKey, verify } from 'node:crypto'
import { isEntitlementId, validatePackPermissions, type PackPermissions } from '@nexcorecode/harness-pack-manifest'
import {
  MarketIndexError,
  parseMarketIndex,
  type MarketIndex,
  type MarketPlugin,
  type MarketVersion,
} from '@nexcorecode/harness-plugin-market-index'

/** The index format this package reads; the envelope carries the same number. */
export const PACK_INDEX_FORMAT = 2

/** Upper bound on the envelope's text, in UTF-16 code units, checked before parsing. */
export const MAX_PACK_INDEX_LENGTH = 8 * 1024 * 1024

/** An index public key the caller trusts. */
export interface TrustedIndexKey {
  /** Id that index envelopes name in `keyId`. */
  keyId: string
  /** The raw 32-byte Ed25519 public key, base64url-encoded. */
  publicKey: string
}

/** Who publishes a Pack. */
export interface PackPublisher {
  /** Stable lowercase id, such as `nexwest`. */
  id: string
  /** Display name. */
  name: string
  /** Whether the index operator verified the publisher's identity. */
  verified: boolean
}

/** One eval run of a Pack version on one model. */
export interface PackEvalResult {
  /** Provider name, such as `deepseek`. */
  provider: string
  /** Model id at that provider. */
  model: string
  /** Eval cases that passed. */
  passed: number
  /** Eval cases run; at least one. */
  total: number
  /** When the run finished, in Unix seconds. */
  evaluatedAt: number
}

/** Pack fields of one plugin entry. */
export interface PackListing {
  publisher: PackPublisher
  /** Entitlement a license must grant; present only for a paid Pack. */
  entitlement?: string
  /** Price as the index shows it, such as `USD 9 / month`; display only, never charged from here. */
  price?: string
}

/** Pack fields of one version. */
export interface PackVersionDetails {
  /** Permissions the version's manifest requests, shown before install. */
  permissions: PackPermissions
  /** npm-style Subresource Integrity of the package tarball, `sha512-` and base64. */
  integrity?: string
  evals: readonly PackEvalResult[]
}

/** A format-1 version with its Pack fields, when the plugin is a Pack. */
export type PackIndexVersion = MarketVersion & { pack?: PackVersionDetails }

/** A format-1 plugin with its Pack fields, when it is a Pack. */
export type PackIndexPlugin = Omit<MarketPlugin, 'versions'> & {
  pack?: PackListing
  versions: readonly PackIndexVersion[]
}

/** A verified, validated format-2 index. */
export type PackIndex = Omit<MarketIndex, 'format' | 'plugins'> & {
  format: typeof PACK_INDEX_FORMAT
  /** The key that signed this index. */
  keyId: string
  plugins: readonly PackIndexPlugin[]
}

/** Why an index was not accepted. */
export type PackIndexRejectionReason =
  | 'too-large'
  | 'malformed'
  | 'unsupported-format'
  | 'unknown-key'
  | 'bad-signature'
  | 'invalid-index'

/** The result of reading one signed index. */
export type PackIndexResult =
  | { ok: true; index: PackIndex }
  | { ok: false; reason: PackIndexRejectionReason; message: string }

/** A Pack field that breaks format 2; `path` is its JSON path, such as `$.plugins[0].pack.publisher.id`. */
export class PackIndexError extends Error {
  /**
   * @param path - JSON path of the offending value.
   * @param reason - The violated rule.
   */
  constructor(readonly path: string, readonly reason: string) {
    super(`${path} ${reason}`)
    this.name = 'PackIndexError'
  }
}

const PUBLISHER_ID = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/u
const INTEGRITY = /^sha512-[A-Za-z0-9+/]{86}==$/u
const MAX_NAME_LENGTH = 100
const MAX_PRICE_LENGTH = 40
const MAX_EVALS = 32
const MAX_TIMESTAMP = 1e11

type Json = Record<string, unknown>

/**
 * Verify a signed index envelope and validate the index inside it.
 * @param text - The envelope file's contents.
 * @param options - Trusted index keys, and the URL the index was read from for resolving relative icons.
 * @returns The index, or why it was rejected; a bad index never throws.
 * @throws {TypeError} When a trusted key is not a 32-byte Ed25519 public key.
 */
export function readSignedPackIndex(
  text: string,
  options: { trustedKeys: readonly TrustedIndexKey[]; indexUrl: string },
): PackIndexResult {
  for (const key of options.trustedKeys) {
    if (decodeBase64Url(key.publicKey)?.length !== 32) {
      throw new TypeError(`trusted index key "${key.keyId}" is not a base64url 32-byte Ed25519 public key`)
    }
  }
  if (text.length > MAX_PACK_INDEX_LENGTH) {
    return reject('too-large', `the index is longer than ${String(MAX_PACK_INDEX_LENGTH)} characters`)
  }
  let envelope: unknown
  try {
    envelope = JSON.parse(text)
  } catch {
    return reject('malformed', 'the index file is not JSON')
  }
  if (!isRecord(envelope)) return reject('malformed', 'the index file is not a JSON object')
  if (envelope.format !== PACK_INDEX_FORMAT) {
    const found = envelope.format === undefined ? 'missing' : JSON.stringify(envelope.format)
    return reject('unsupported-format', `format ${found} is not ${String(PACK_INDEX_FORMAT)}`)
  }
  const { keyId, payload, signature } = envelope
  if (typeof keyId !== 'string' || typeof payload !== 'string' || typeof signature !== 'string') {
    return reject('malformed', 'keyId, payload and signature must be strings')
  }
  const trusted = options.trustedKeys.find(key => key.keyId === keyId)
  if (!trusted) return reject('unknown-key', `key "${keyId}" is not a trusted index key`)
  const payloadBytes = decodeBase64Url(payload)
  const signatureBytes = decodeBase64Url(signature)
  if (!payloadBytes || !signatureBytes) return reject('malformed', 'payload and signature must be base64url')
  const publicKey = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: trusted.publicKey }, format: 'jwk' })
  if (!verify(null, payloadBytes, publicKey, signatureBytes)) {
    return reject('bad-signature', `the signature does not match key "${keyId}"`)
  }
  let document: unknown
  try {
    document = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(payloadBytes))
  } catch {
    return reject('malformed', 'the signed payload is not UTF-8 JSON')
  }
  try {
    return { ok: true, index: { ...parsePackIndex(document, options.indexUrl), keyId } }
  } catch (error) {
    /* v8 ignore else -- parsePackIndex throws only index errors; anything else is a defect to surface. */
    if (error instanceof PackIndexError || error instanceof MarketIndexError) {
      return reject('invalid-index', error.message)
    }
    /* v8 ignore next -- see the else above. */
    throw error
  }
}

/**
 * Validate an already verified format-2 index document.
 *
 * Format-1 rules apply to everything format 1 defines; members neither format
 * defines are dropped. A plugin with a `pack` object is a Pack, and every one of
 * its versions must carry a `pack` object with its permissions.
 * @param value - The parsed index document.
 * @param indexUrl - Absolute URL the index was read from; relative icons resolve against it.
 * @returns The index without `keyId`.
 * @throws {MarketIndexError} For the first violated format-1 rule.
 * @throws {PackIndexError} For the first violated Pack rule.
 */
export function parsePackIndex(value: unknown, indexUrl: string): Omit<PackIndex, 'keyId'> {
  const document = objectAt(value, '$')
  if (document.format !== PACK_INDEX_FORMAT) fail('$.format', `must be ${String(PACK_INDEX_FORMAT)}`)
  const base = parseMarketIndex({ ...document, format: 1 }, indexUrl)
  const rawPlugins = document.plugins as readonly unknown[]
  const plugins = base.plugins.map((plugin, position) => {
    const path = `$.plugins[${String(position)}]`
    const raw = objectAt(rawPlugins[position], path)
    if (raw.pack === undefined) {
      rejectStrayVersionPack(raw, path)
      return plugin
    }
    const pack = listing(raw.pack, `${path}.pack`)
    const details = versionDetails(raw.versions, `${path}.versions`)
    const versions = plugin.versions.map((version) => {
      const found = details.get(version.version)
      /* v8 ignore next -- the market index keeps each version string, and versionDetails keyed every one. */
      if (!found) fail(`${path}.versions`, `has no pack object for ${version.version}`)
      return { ...version, pack: found }
    })
    return { ...plugin, pack, versions }
  })
  return { ...base, format: PACK_INDEX_FORMAT, plugins }
}

/**
 * Whether a listed Pack needs a license to load.
 * @param plugin - A plugin from a format-2 index.
 * @returns `true` when the plugin is a Pack with an entitlement.
 */
export function isPaidListing(plugin: PackIndexPlugin): boolean {
  return plugin.pack?.entitlement !== undefined
}

function listing(value: unknown, path: string): PackListing {
  const pack = objectAt(value, path)
  noUnknown(pack, path, ['publisher', 'entitlement', 'price'])
  const publisherObject = objectAt(pack.publisher, `${path}.publisher`)
  noUnknown(publisherObject, `${path}.publisher`, ['id', 'name', 'verified'])
  const id = publisherObject.id
  if (typeof id !== 'string' || !PUBLISHER_ID.test(id)) {
    fail(`${path}.publisher.id`, 'must be a lowercase id of letters, digits and hyphens, such as "nexwest"')
  }
  const name = text(publisherObject.name, `${path}.publisher.name`, MAX_NAME_LENGTH)
  if (typeof publisherObject.verified !== 'boolean') fail(`${path}.publisher.verified`, 'must be true or false')
  const result: PackListing = { publisher: { id, name, verified: publisherObject.verified } }
  if (pack.entitlement !== undefined) {
    if (!isEntitlementId(pack.entitlement)) fail(`${path}.entitlement`, 'must be a lowercase entitlement id such as "pack-design"')
    result.entitlement = pack.entitlement
  }
  if (pack.price !== undefined) {
    if (result.entitlement === undefined) fail(`${path}.price`, 'is only allowed on a Pack with an entitlement')
    result.price = text(pack.price, `${path}.price`, MAX_PRICE_LENGTH)
  }
  return result
}

function versionDetails(value: unknown, path: string): Map<string, PackVersionDetails> {
  const details = new Map<string, PackVersionDetails>()
  ;(value as readonly unknown[]).forEach((entry, position) => {
    const versionPath = `${path}[${String(position)}]`
    const version = objectAt(entry, versionPath)
    if (version.pack === undefined) fail(`${versionPath}.pack`, 'is required for every version of a Pack')
    details.set(String(version.version), versionPack(version.pack, `${versionPath}.pack`))
  })
  return details
}

function versionPack(value: unknown, path: string): PackVersionDetails {
  const pack = objectAt(value, path)
  noUnknown(pack, path, ['permissions', 'integrity', 'evals'])
  const permissions = validatePackPermissions(pack.permissions, `${path}.permissions`)
  if (!permissions.ok) {
    const [first] = permissions.issues
    /* v8 ignore next -- a failed permissions result always carries at least one issue. */
    fail(first?.path ?? `${path}.permissions`, first?.message ?? 'is invalid')
  }
  const result: PackVersionDetails = { permissions: permissions.permissions, evals: evals(pack.evals, `${path}.evals`) }
  if (pack.integrity !== undefined) {
    if (typeof pack.integrity !== 'string' || !INTEGRITY.test(pack.integrity)) {
      fail(`${path}.integrity`, 'must be a sha512 Subresource Integrity value, "sha512-" and 88 base64 characters')
    }
    result.integrity = pack.integrity
  }
  return result
}

function evals(value: unknown, path: string): PackEvalResult[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) fail(path, 'must be a list')
  if (value.length > MAX_EVALS) fail(path, `must list at most ${String(MAX_EVALS)} results`)
  return value.map((entry: unknown, position) => {
    const entryPath = `${path}[${String(position)}]`
    const result = objectAt(entry, entryPath)
    noUnknown(result, entryPath, ['provider', 'model', 'passed', 'total', 'evaluatedAt'])
    const total = count(result.total, `${entryPath}.total`)
    if (total === 0) fail(`${entryPath}.total`, 'must be at least 1')
    const passed = count(result.passed, `${entryPath}.passed`)
    if (passed > total) fail(`${entryPath}.passed`, 'must not exceed total')
    const evaluatedAt = count(result.evaluatedAt, `${entryPath}.evaluatedAt`)
    if (evaluatedAt >= MAX_TIMESTAMP) fail(`${entryPath}.evaluatedAt`, 'must be Unix seconds')
    return {
      provider: text(result.provider, `${entryPath}.provider`, MAX_NAME_LENGTH),
      model: text(result.model, `${entryPath}.model`, MAX_NAME_LENGTH),
      passed,
      total,
      evaluatedAt,
    }
  })
}

function rejectStrayVersionPack(plugin: Json, path: string): void {
  ;(plugin.versions as readonly unknown[]).forEach((entry, position) => {
    if (isRecord(entry) && entry.pack !== undefined) {
      fail(`${path}.versions[${String(position)}].pack`, 'needs a pack object on its plugin')
    }
  })
}

function objectAt(value: unknown, path: string): Json {
  if (!isRecord(value)) fail(path, 'must be an object')
  return value
}

function text(value: unknown, path: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > maxLength) {
    fail(path, `must be non-empty text of at most ${String(maxLength)} characters`)
  }
  return value
}

function count(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) fail(path, 'must be a whole number, 0 or more')
  return value
}

function noUnknown(value: Json, path: string, known: readonly string[]): void {
  for (const key of Object.keys(value)) {
    if (!known.includes(key)) fail(`${path}.${key}`, 'is not a known field')
  }
}

function fail(path: string, reason: string): never {
  throw new PackIndexError(path, reason)
}

function reject(reason: PackIndexRejectionReason, message: string): PackIndexResult {
  return { ok: false, reason, message }
}

function decodeBase64Url(value: string): Uint8Array | undefined {
  if (!/^[A-Za-z0-9_-]*$/u.test(value)) return undefined
  return Buffer.from(value, 'base64url')
}

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
