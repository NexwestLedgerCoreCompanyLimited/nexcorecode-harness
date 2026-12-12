// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.0
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TrustedKey } from '@nexcorecode/harness-pack-entitlement'
import type { PackManifest } from '@nexcorecode/harness-pack-manifest'
import {
  MAX_LICENSE_FILES,
  gatePack,
  packLicenseDirectory,
  packLicenseDirectoryDisplay,
  readInstalledLicenses,
} from '../src/index.ts'

const readFailure = vi.hoisted((): { file?: string; error?: unknown } => ({}))

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...actual,
    readFile: async (path: string, encoding: BufferEncoding) => {
      if (readFailure.file !== undefined && path.endsWith(readFailure.file)) throw readFailure.error
      return actual.readFile(path, encoding)
    },
  }
})

function issuer(keyId: string): { key: TrustedKey; privateKey: KeyObject } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  return { key: { keyId, publicKey: String(publicKey.export({ format: 'jwk' }).x) }, privateKey }
}

const main = issuer('nexcore-2026')
const stranger = issuer('stranger')

function licenseText(overrides: Record<string, unknown> = {}, signer = main): string {
  const bytes = Buffer.from(JSON.stringify({
    licenseId: 'lic_001',
    licensee: 'org_acme',
    entitlements: ['pack-design'],
    issuedAt: '2026-12-01T00:00:00Z',
    expiresAt: '2027-01-01T00:00:00Z',
    ...overrides,
  }))
  return JSON.stringify({
    format: 1,
    keyId: signer.key.keyId,
    payload: bytes.toString('base64url'),
    signature: sign(null, bytes, signer.privateKey).toString('base64url'),
  })
}

function manifest(entitlement?: string): PackManifest {
  return {
    format: 1,
    name: '@nexcorecode/pack-design',
    version: '0.1.0',
    title: 'Design studio',
    license: entitlement === undefined ? { spdx: 'MIT' } : { spdx: 'LicenseRef-NexCore-Commercial', entitlement },
    permissions: { filesystem: 'none', network: [], secrets: [] },
    components: {},
  }
}

let home: string

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'pack-gate-'))
})

afterEach(async () => {
  await rm(home, { recursive: true, force: true })
})

async function install(file: string, text: string): Promise<void> {
  const directory = packLicenseDirectory(home)
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, file), text)
}

function at(now: string): { trustedKeys: TrustedKey[]; home: string; now: Date } {
  return { trustedKeys: [main.key], home, now: new Date(now) }
}

describe('packLicenseDirectory', () => {
  it('lives in the data category of the home', () => {
    expect(packLicenseDirectory(home)).toBe(join(home, 'data', 'pack-gate', 'licenses'))
  })

  it('is displayed without an absolute path', () => {
    expect(packLicenseDirectoryDisplay(home, { NEXCORE_HOME: home })).toBe('$NEXCORE_HOME/data/pack-gate/licenses')
  })
})

describe('gatePack', () => {
  it('allows a free Pack without a license directory or trusted keys', async () => {
    const decision = await gatePack(manifest(), { trustedKeys: [], home: join(home, 'missing') })
    expect(decision).toEqual({ allowed: true, paid: false })
  })

  it('refuses a paid Pack when no license is installed and says where to put one', async () => {
    const decision = await gatePack(manifest('pack-design'), at('2026-12-15T00:00:00Z'))
    expect(decision.allowed).toBe(false)
    if (decision.allowed) return
    expect(decision.message).toContain('@nexcorecode/pack-design@0.1.0 needs the "pack-design" entitlement')
    expect(decision.message).toContain('no license is installed')
    expect(decision.message).toContain('data/pack-gate/licenses')
    expect(decision.message).not.toContain(home)
  })

  it('allows a paid Pack with an active license that grants its entitlement', async () => {
    await install('design.json', licenseText())
    const decision = await gatePack(manifest('pack-design'), at('2026-12-15T00:00:00Z'))
    expect(decision).toEqual({ allowed: true, paid: true, licenseId: 'lic_001', inGrace: false })
  })

  it('allows a license in its grace period with a warning that names the end of the grace period', async () => {
    await install('design.json', licenseText())
    const decision = await gatePack(manifest('pack-design'), at('2027-01-03T00:00:00Z'))
    expect(decision).toMatchObject({ allowed: true, paid: true, licenseId: 'lic_001', inGrace: true })
    if (!decision.allowed || !decision.paid) return
    expect(decision.warning).toContain('until 2027-01-08T00:00:00.000Z')
  })

  it('refuses once the grace period has ended and names the expiry', async () => {
    await install('design.json', licenseText())
    const decision = await gatePack(manifest('pack-design'), at('2027-01-09T00:00:00Z'))
    expect(decision).toMatchObject({ allowed: false })
    if (decision.allowed) return
    expect(decision.message).toContain('license lic_001 expired on 2027-01-01T00:00:00.000Z')
  })

  it('refuses a license signed by an untrusted key, and a license for another entitlement', async () => {
    await install('a.json', licenseText({}, stranger))
    await install('b.json', licenseText({ licenseId: 'lic_002', entitlements: ['pack-video'] }))
    const decision = await gatePack(manifest('pack-design'), at('2026-12-15T00:00:00Z'))
    expect(decision).toMatchObject({ allowed: false })
    if (decision.allowed) return
    expect(decision.message).toContain('unknown-key')
    expect(decision.message).toContain('license lic_002 does not include it')
  })

  it('refuses every paid Pack when no issuer key is trusted', async () => {
    await install('design.json', licenseText())
    const decision = await gatePack(manifest('pack-design'), { trustedKeys: [], home, now: new Date('2026-12-15T00:00:00Z') })
    expect(decision.allowed).toBe(false)
  })

  it('finds the granting license among broken files', async () => {
    await install('0-broken.json', '{not json')
    await install('1-design.json', licenseText())
    const decision = await gatePack(manifest('pack-design'), at('2026-12-15T00:00:00Z'))
    expect(decision).toMatchObject({ allowed: true, licenseId: 'lic_001' })
  })
})

describe('readInstalledLicenses', () => {
  it('reads only .json files, in name order, and skips directories', async () => {
    await install('b.json', licenseText({ licenseId: 'lic_b' }))
    await install('a.json', licenseText({ licenseId: 'lic_a' }))
    await install('notes.txt', 'not a license')
    await mkdir(join(packLicenseDirectory(home), 'nested.json'))
    const installed = await readInstalledLicenses(at('2026-12-15T00:00:00Z'))
    expect(installed.map(entry => entry.file)).toEqual(['a.json', 'b.json'])
    expect(installed.map(entry => entry.verdict.status)).toEqual(['active', 'active'])
  })

  it('rejects a file too large to be a license without reading it', async () => {
    await install('big.json', 'x'.repeat(64 * 1024 * 3 + 1))
    const [entry] = await readInstalledLicenses(at('2026-12-15T00:00:00Z'))
    expect(entry?.verdict).toMatchObject({ status: 'rejected', reason: 'too-large' })
  })

  it('reports the files past the limit instead of reading them', async () => {
    const directory = packLicenseDirectory(home)
    await mkdir(directory, { recursive: true })
    for (let index = 0; index <= MAX_LICENSE_FILES; index++) {
      await writeFile(join(directory, `${String(index).padStart(4, '0')}.json`), '{}')
    }
    const installed = await readInstalledLicenses(at('2026-12-15T00:00:00Z'))
    expect(installed).toHaveLength(MAX_LICENSE_FILES + 1)
    expect(installed.at(-1)?.verdict).toMatchObject({ status: 'rejected', reason: 'too-large' })
  })

  it.each([
    ['an error code', Object.assign(new Error('denied'), { code: 'EACCES' }), 'EACCES'],
    ['an error without a code', new Error('denied'), 'error'],
    ['a non-string code', Object.assign(new Error('denied'), { code: 13 }), 'error'],
    ['a non-error rejection', 'denied', 'error'],
  ])('rejects a file it cannot read with %s and keeps going', async (_label, error, code) => {
    await install('locked.json', licenseText())
    await install('open.json', licenseText({ licenseId: 'lic_open' }))
    Object.assign(readFailure, { file: 'locked.json', error })
    try {
      const installed = await readInstalledLicenses(at('2026-12-15T00:00:00Z'))
      expect(installed[0]?.verdict).toMatchObject({ status: 'rejected', reason: 'malformed', detail: `the file could not be read (${code})` })
      expect(installed[1]?.verdict.status).toBe('active')
    } finally {
      delete readFailure.file
    }
  })

  it('verifies against the current time when no clock is given', async () => {
    await install('far.json', licenseText({ expiresAt: '2999-01-01T00:00:00Z' }))
    const [entry] = await readInstalledLicenses({ trustedKeys: [main.key], home })
    expect(entry?.verdict.status).toBe('active')
  })

  it('throws when the license path is not a directory', async () => {
    await mkdir(join(home, 'data', 'pack-gate'), { recursive: true })
    await writeFile(packLicenseDirectory(home), 'a file')
    await expect(readInstalledLicenses(at('2026-12-15T00:00:00Z'))).rejects.toThrow('Cannot list the Pack license directory')
  })
})
