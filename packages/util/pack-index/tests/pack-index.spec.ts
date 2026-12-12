// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.0
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  MAX_PACK_INDEX_LENGTH,
  PackIndexError,
  isPaidListing,
  parsePackIndex,
  readSignedPackIndex,
  type TrustedIndexKey,
} from '../src/index.ts'

const INDEX_URL = 'https://packs.example/nexcore/index.json'
const INTEGRITY = `sha512-${'A'.repeat(86)}==`

function indexKey(keyId: string): { key: TrustedIndexKey; privateKey: KeyObject } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  return { key: { keyId, publicKey: String(publicKey.export({ format: 'jwk' }).x) }, privateKey }
}

const main = indexKey('index-2026')
const stranger = indexKey('stranger')

function version(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: '1.0.0',
    publishTimestamp: 1790476800,
    source: { type: 'npm' },
    pack: {
      permissions: { filesystem: 'read-only', network: ['api.example.com'] },
      integrity: INTEGRITY,
      evals: [{ provider: 'deepseek', model: 'deepseek-chat', passed: 18, total: 20, evaluatedAt: 1790476900 }],
    },
    ...overrides,
  }
}

function pack(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: '@nexwest/pack-design',
    pack: {
      publisher: { id: 'nexwest', name: 'Nexwest Ledger Core', verified: true },
      entitlement: 'pack-design',
      price: 'USD 9 / month',
    },
    versions: [version()],
    ...overrides,
  }
}

function document(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { format: 2, title: 'NexCore Packs', plugins: [pack()], ...overrides }
}

function envelope(value: unknown, signer = main, overrides: Record<string, unknown> = {}): string {
  const bytes = Buffer.from(JSON.stringify(value))
  return JSON.stringify({
    format: 2,
    keyId: signer.key.keyId,
    payload: bytes.toString('base64url'),
    signature: sign(null, bytes, signer.privateKey).toString('base64url'),
    ...overrides,
  })
}

function read(text: string): ReturnType<typeof readSignedPackIndex> {
  return readSignedPackIndex(text, { trustedKeys: [main.key], indexUrl: INDEX_URL })
}

function rejection(value: unknown): PackIndexError {
  try {
    parsePackIndex(value, INDEX_URL)
  } catch (error) {
    if (error instanceof PackIndexError) return error
    throw error
  }
  throw new Error('index was accepted')
}

describe('readSignedPackIndex', () => {
  it('accepts a signed index and returns its Pack fields with the signing key', () => {
    const result = read(envelope(document()))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.index.keyId).toBe('index-2026')
    expect(result.index.format).toBe(2)
    const [plugin] = result.index.plugins
    expect(plugin?.pack).toEqual({
      publisher: { id: 'nexwest', name: 'Nexwest Ledger Core', verified: true },
      entitlement: 'pack-design',
      price: 'USD 9 / month',
    })
    expect(plugin?.versions[0]?.pack).toEqual({
      permissions: { filesystem: 'read-only', network: ['api.example.com'], secrets: [] },
      integrity: INTEGRITY,
      evals: [{ provider: 'deepseek', model: 'deepseek-chat', passed: 18, total: 20, evaluatedAt: 1790476900 }],
    })
    expect(plugin && isPaidListing(plugin)).toBe(true)
  })

  it('rejects an envelope signed by an untrusted key', () => {
    expect(read(envelope(document(), stranger))).toMatchObject({ ok: false, reason: 'unknown-key' })
  })

  it('rejects a payload changed after signing', () => {
    const text = JSON.parse(envelope(document())) as Record<string, string>
    const changed = Buffer.from(JSON.stringify(document({ title: 'Changed' }))).toString('base64url')
    expect(read(JSON.stringify({ ...text, payload: changed }))).toMatchObject({ ok: false, reason: 'bad-signature' })
  })

  it('rejects a signature from another key that claims a trusted key id', () => {
    const forged = envelope(document(), { key: { ...stranger.key, keyId: main.key.keyId }, privateKey: stranger.privateKey })
    expect(read(forged)).toMatchObject({ ok: false, reason: 'bad-signature' })
  })

  it('rejects text that is not a format-2 envelope before checking any signature', () => {
    expect(read('not json')).toMatchObject({ ok: false, reason: 'malformed' })
    expect(read('[]')).toMatchObject({ ok: false, reason: 'malformed' })
    expect(read(envelope(document(), main, { format: 1 }))).toMatchObject({ ok: false, reason: 'unsupported-format' })
    expect(read(envelope(document(), main, { format: undefined }))).toMatchObject({ ok: false, reason: 'unsupported-format', message: 'format missing is not 2' })
    expect(read(envelope(document(), main, { signature: 'not base64url!' }))).toMatchObject({ ok: false, reason: 'malformed' })
    expect(read(envelope(document(), main, { payload: 7 }))).toMatchObject({ ok: false, reason: 'malformed' })
  })

  it('rejects an envelope over the size limit without parsing it', () => {
    expect(read(' '.repeat(MAX_PACK_INDEX_LENGTH + 1))).toMatchObject({ ok: false, reason: 'too-large' })
  })

  it('rejects a signed payload that is not UTF-8 JSON', () => {
    const bytes = Buffer.from([0xff, 0xfe, 0x00])
    const text = JSON.stringify({
      format: 2, keyId: main.key.keyId, payload: bytes.toString('base64url'),
      signature: sign(null, bytes, main.privateKey).toString('base64url'),
    })
    expect(read(text)).toMatchObject({ ok: false, reason: 'malformed' })
  })

  it('reports a signed but invalid index with the JSON path of the problem', () => {
    const result = read(envelope(document({ plugins: [pack({ versions: [version({ pack: undefined })] })] })))
    expect(result).toMatchObject({ ok: false, reason: 'invalid-index' })
    if (!result.ok) expect(result.message).toContain('$.plugins[0].versions[0].pack')
    const formatOne = read(envelope(document({ plugins: [pack({ name: 'Not A Name' })] })))
    expect(formatOne).toMatchObject({ ok: false, reason: 'invalid-index' })
  })

  it('throws when a trusted key is not an Ed25519 public key', () => {
    expect(() => readSignedPackIndex('{}', { trustedKeys: [{ keyId: 'bad', publicKey: 'abc' }], indexUrl: INDEX_URL }))
      .toThrow(TypeError)
  })
})

describe('parsePackIndex', () => {
  it('keeps a plain plugin as format 1 has it, with no pack fields', () => {
    const index = parsePackIndex(document({ plugins: [{ name: '@scope/dsh-foo', versions: [version({ pack: undefined })] }] }), INDEX_URL)
    expect(index.plugins[0]?.pack).toBeUndefined()
    expect(index.plugins[0]?.versions[0]).not.toHaveProperty('pack')
  })

  it('matches version details by version string after versions are sorted', () => {
    const index = parsePackIndex(document({
      plugins: [pack({
        versions: [
          version({ version: '1.0.0', pack: { permissions: { filesystem: 'none' } } }),
          version({ version: '2.0.0', pack: { permissions: { filesystem: 'workspace-write' } } }),
        ],
      })],
    }), INDEX_URL)
    const versions = index.plugins[0]?.versions ?? []
    expect(versions.map(entry => [entry.version, entry.pack?.permissions.filesystem])).toEqual([
      ['2.0.0', 'workspace-write'],
      ['1.0.0', 'none'],
    ])
    expect(versions[0]?.pack?.evals).toEqual([])
  })

  it('treats a Pack without an entitlement as free', () => {
    const index = parsePackIndex(document({ plugins: [pack({ pack: { publisher: { id: 'jane', name: 'Jane', verified: false } } })] }), INDEX_URL)
    const plugin = index.plugins[0]
    expect(plugin && isPaidListing(plugin)).toBe(false)
  })

  it.each([
    [{ format: 1 }, '$.format'],
    [{ plugins: [pack({ pack: { publisher: { id: 'Nexwest', name: 'N', verified: true } } })] }, '$.plugins[0].pack.publisher.id'],
    [{ plugins: [pack({ pack: { publisher: { id: 'n', name: '', verified: true } } })] }, '$.plugins[0].pack.publisher.name'],
    [{ plugins: [pack({ pack: { publisher: { id: 'n', name: 'N', verified: 'yes' } } })] }, '$.plugins[0].pack.publisher.verified'],
    [{ plugins: [pack({ pack: { publisher: { id: 'n', name: 'N', verified: true }, price: 'USD 1' } })] }, '$.plugins[0].pack.price'],
    [{ plugins: [pack({ pack: { publisher: { id: 'n', name: 'N', verified: true }, entitlement: 'Pack Design' } })] }, '$.plugins[0].pack.entitlement'],
    [{ plugins: [pack({ pack: { publisher: { id: 'n', name: 'N', verified: true }, entitlement: 'pack-x', price: 'x'.repeat(41) } })] }, '$.plugins[0].pack.price'],
    [{ plugins: [pack({ pack: { publisher: { id: 'n', name: 'N', verified: true }, seller: 'x' } })] }, '$.plugins[0].pack.seller'],
    [{ plugins: [pack({ versions: [version({ pack: { permissions: { filesystem: 'everything' } } })] })] }, '$.plugins[0].versions[0].pack.permissions.filesystem'],
    [{ plugins: [pack({ versions: [version({ pack: { permissions: { filesystem: 'none' }, integrity: 'sha1-abc' } })] })] }, '$.plugins[0].versions[0].pack.integrity'],
    [{ plugins: [pack({ versions: [version({ pack: { permissions: { filesystem: 'none' }, evals: [{ provider: 'p', model: 'm', passed: 3, total: 2, evaluatedAt: 1 }] } })] })] }, '$.plugins[0].versions[0].pack.evals[0].passed'],
    [{ plugins: [pack({ versions: [version({ pack: { permissions: { filesystem: 'none' }, evals: [{ provider: 'p', model: 'm', passed: 0, total: 0, evaluatedAt: 1 }] } })] })] }, '$.plugins[0].versions[0].pack.evals[0].total'],
    [{ plugins: [pack({ versions: [version({ pack: { permissions: { filesystem: 'none' }, evals: [{ provider: 'p', model: 'm', passed: 1, total: 1, evaluatedAt: 1790476900000 }] } })] })] }, '$.plugins[0].versions[0].pack.evals[0].evaluatedAt'],
    [{ plugins: [{ name: '@scope/dsh-foo', versions: [version()] }] }, '$.plugins[0].versions[0].pack'],
    [{ plugins: [pack({ versions: [version({ pack: null })] })] }, '$.plugins[0].versions[0].pack'],
    [{ plugins: [pack({ versions: [version({ pack: { permissions: { filesystem: 'none' }, evals: 'all passed' } })] })] }, '$.plugins[0].versions[0].pack.evals'],
    [{ plugins: [pack({ versions: [version({ pack: { permissions: { filesystem: 'none' }, evals: Array.from({ length: 33 }, () => ({})) } })] })] }, '$.plugins[0].versions[0].pack.evals'],
    [{ plugins: [pack({ versions: [version({ pack: { permissions: { filesystem: 'none' }, evals: [{ provider: 'p', model: 'm', passed: -1, total: 1, evaluatedAt: 1 }] } })] })] }, '$.plugins[0].versions[0].pack.evals[0].passed'],
  ])('rejects %j at %s', (overrides, path) => {
    expect(rejection(document(overrides)).path).toBe(path)
  })
})
