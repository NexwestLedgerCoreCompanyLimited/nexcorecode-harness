// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto'
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TrustedKey } from '@nexcorecode/harness-pack-entitlement'
import { packLicenseDirectory } from '@nexcorecode/harness-pack-gate'
import {
  NEXCORE_INDEX_KEYS,
  NEXCORE_ISSUER_KEYS,
  runPackCommand,
  type PackCommandContext,
  type PackInstaller,
} from '../src/index.ts'

function keyPair(keyId: string): { key: TrustedKey; privateKey: KeyObject } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  return { key: { keyId, publicKey: String(publicKey.export({ format: 'jwk' }).x) }, privateKey }
}

const indexKey = keyPair('index-2026')
const issuerKey = keyPair('issuer-2026')
const NOW = new Date('2026-12-11T00:00:00Z')

function envelope(format: number, value: unknown, signer: { key: TrustedKey; privateKey: KeyObject }): string {
  const bytes = Buffer.from(JSON.stringify(value))
  return JSON.stringify({
    format,
    keyId: signer.key.keyId,
    payload: bytes.toString('base64url'),
    signature: sign(null, bytes, signer.privateKey).toString('base64url'),
  })
}

function packVersion(version: string, filesystem = 'read-only'): Record<string, unknown> {
  return {
    version,
    publishTimestamp: 1790476800,
    source: { type: 'npm' },
    pack: { permissions: { filesystem, network: ['api.example.com'], secrets: ['EXAMPLE_TOKEN'] } },
  }
}

const INDEX = {
  format: 2,
  title: 'NexCore Packs',
  plugins: [
    {
      name: '@nexwest/pack-design',
      pack: { publisher: { id: 'nexwest', name: 'Nexwest', verified: true }, entitlement: 'pack-design', price: 'USD 9 / month' },
      versions: [packVersion('1.0.0', 'none'), packVersion('1.1.0')],
    },
    {
      name: '@jane/pack-notes',
      pack: { publisher: { id: 'jane', name: 'Jane', verified: false } },
      versions: [packVersion('0.1.0')],
    },
    { name: '@scope/dsh-plain', versions: [{ version: '1.0.0', publishTimestamp: 1790476800, source: { type: 'npm' } }] },
  ],
}

function license(entitlements: string[], expiresAt = '2027-01-01T00:00:00Z'): string {
  return envelope(1, {
    licenseId: 'lic_001',
    licensee: 'org_acme',
    entitlements,
    issuedAt: '2026-12-01T00:00:00Z',
    expiresAt,
  }, issuerKey)
}

let home: string
let work: string
let out: string
let err: string
let installer: PackInstaller & { install: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> }

function context(overrides: Partial<PackCommandContext> = {}): PackCommandContext {
  return {
    stdout: (text) => { out += text },
    stderr: (text) => { err += text },
    trustedIndexKeys: [indexKey.key],
    trustedIssuerKeys: [issuerKey.key],
    installer,
    home,
    env: {},
    now: NOW,
    cwd: work,
    ...overrides,
  }
}

async function run(args: string[], overrides: Partial<PackCommandContext> = {}): Promise<number> {
  return runPackCommand(args, context(overrides))
}

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'pack-cli-home-'))
  work = await mkdtemp(join(tmpdir(), 'pack-cli-work-'))
  await writeFile(join(work, 'index.json'), envelope(2, INDEX, indexKey))
  out = ''
  err = ''
  installer = { install: vi.fn(async () => 0), remove: vi.fn(async () => 0) }
})

afterEach(async () => {
  await rm(home, { recursive: true, force: true })
  await rm(work, { recursive: true, force: true })
})

describe('build keys', () => {
  it('ships with no trusted keys until the owner creates them', () => {
    expect(NEXCORE_INDEX_KEYS).toEqual([])
    expect(NEXCORE_ISSUER_KEYS).toEqual([])
  })
})

describe('pack list', () => {
  it('lists only Packs, with publisher, price and license state', async () => {
    expect(await run(['list', '--index', 'index.json'])).toBe(0)
    expect(out).toBe(
      '@nexwest/pack-design@1.1.0  by Nexwest (nexwest, verified)  USD 9 / month, needs "pack-design", not licensed\n'
      + '@jane/pack-notes@0.1.0  by Jane (jane)  free\n',
    )
  })

  it('shows a paid Pack as licensed once a granting license is installed', async () => {
    await writeFile(join(work, 'lic.json'), license(['pack-design']))
    await run(['license', 'import', 'lic.json'])
    out = ''
    await run(['list', '--index', 'index.json'])
    expect(out).toContain('needs "pack-design", licensed\n')
  })

  it('reports an index with no Packs, and reads no licenses for free Packs', async () => {
    await writeFile(join(work, 'plain.json'), envelope(2, { ...INDEX, plugins: [INDEX.plugins[2]] }, indexKey))
    expect(await run(['list', '--index', 'plain.json'])).toBe(0)
    expect(out).toBe('No Packs in this index.\n')
    out = ''
    await writeFile(join(work, 'free.json'), envelope(2, { ...INDEX, plugins: [INDEX.plugins[1]] }, indexKey))
    expect(await run(['list', '--index', join(work, 'free.json')], { cwd: undefined })).toBe(0)
    expect(out).toBe('@jane/pack-notes@0.1.0  by Jane (jane)  free\n')
  })

  it('labels a paid Pack without a listed price as paid', async () => {
    const unpriced = { ...INDEX, plugins: [{ ...INDEX.plugins[0], pack: { publisher: { id: 'nexwest', name: 'Nexwest', verified: true }, entitlement: 'pack-design' } }] }
    await writeFile(join(work, 'unpriced.json'), envelope(2, unpriced, indexKey))
    expect(await run(['list', '--index', 'unpriced.json'])).toBe(0)
    expect(out).toContain('  paid, needs "pack-design", not licensed\n')
  })

  it('refuses an index too large to read and one signed by another key', async () => {
    await writeFile(join(work, 'huge.json'), Buffer.alloc(3 * 8 * 1024 * 1024 + 1, 0x20))
    expect(await run(['list', '--index', 'huge.json'])).toBe(1)
    expect(err).toBe('nexcore pack: the index file huge.json is too large\n')
    err = ''
    await writeFile(join(work, 'other.json'), envelope(2, INDEX, issuerKey))
    expect(await run(['list', '--index', 'other.json'])).toBe(1)
    expect(err).toContain('(unknown-key)')
    expect(err).not.toContain('This build trusts no index key yet.')
  })

  it('refuses an index signed by a key this build does not trust, and says so', async () => {
    expect(await run(['list', '--index', 'index.json'], { trustedIndexKeys: [] })).toBe(1)
    expect(err).toContain('(unknown-key)')
    expect(err).toContain('This build trusts no index key yet.')
  })
})

describe('pack install', () => {
  it('shows the permissions and installs nothing without --yes', async () => {
    expect(await run(['install', '@jane/pack-notes', '--index', 'index.json', '--profile', 'tui'])).toBe(1)
    expect(out).toContain('@jane/pack-notes@0.1.0 by Jane asks for:\n  filesystem: read-only\n  network: api.example.com\n  secret: EXAMPLE_TOKEN\n')
    expect(out).toContain('Nothing was installed')
    expect(installer.install).not.toHaveBeenCalled()
  })

  it('installs the exact version from the index with --yes', async () => {
    expect(await run(['install', '@jane/pack-notes', '--index', 'index.json', '--profile', 'tui', '--yes'])).toBe(0)
    expect(installer.install).toHaveBeenCalledWith({ spec: '@jane/pack-notes@0.1.0' }, 'tui')
  })

  it('installs a named version and refuses one the index does not list', async () => {
    await writeFile(join(work, 'lic.json'), license(['pack-design']))
    await run(['license', 'import', 'lic.json'])
    expect(await run(['install', '@nexwest/pack-design@1.0.0', '--index', 'index.json', '--profile', 'tui', '--yes'])).toBe(0)
    expect(out).toContain('  filesystem: none\n')
    expect(installer.install).toHaveBeenCalledWith({ spec: '@nexwest/pack-design@1.0.0' }, 'tui')
    expect(await run(['install', '@nexwest/pack-design@9.9.9', '--index', 'index.json', '--profile', 'tui', '--yes'])).toBe(1)
    expect(err).toContain('has no version 9.9.9')
  })

  it('refuses a paid Pack without a license before showing or installing anything', async () => {
    expect(await run(['install', '@nexwest/pack-design', '--index', 'index.json', '--profile', 'tui', '--yes'])).toBe(1)
    expect(err).toContain('needs the "pack-design" entitlement')
    expect(err).toContain('nexcore pack license import <file>')
    expect(installer.install).not.toHaveBeenCalled()
  })

  it('refuses a plain plugin and a name the index does not have', async () => {
    expect(await run(['install', '@scope/dsh-plain', '--index', 'index.json', '--profile', 'tui', '--yes'])).toBe(1)
    expect(err).toContain('install it with nexcore plugin')
    expect(await run(['install', '@nobody/missing', '--index', 'index.json', '--profile', 'tui', '--yes'])).toBe(1)
    expect(err).toContain('is not in the index')
  })

  it('needs an installer to install', async () => {
    expect(await run(['install', '@jane/pack-notes', '--index', 'index.json', '--profile', 'tui', '--yes'], { installer: undefined })).toBe(1)
    expect(err).toContain('installing is not available here')
  })
})

describe('pack remove', () => {
  it('passes the name and profile to the installer', async () => {
    expect(await run(['remove', '@jane/pack-notes', '--profile', 'tui'])).toBe(0)
    expect(installer.remove).toHaveBeenCalledWith('@jane/pack-notes', 'tui')
  })
  it('needs an installer to remove', async () => {
    expect(await run(['remove', '@jane/pack-notes', '--profile', 'tui'], { installer: undefined })).toBe(1)
    expect(err).toBe('nexcore pack: removing is not available here\n')
  })

  it('reports a failure that is not an Error', async () => {
    const failing = { install: vi.fn(), remove: vi.fn(async () => { throw 'profile is locked' }) }
    expect(await run(['remove', '@jane/pack-notes', '--profile', 'tui'], { installer: failing })).toBe(1)
    expect(err).toBe('nexcore pack: profile is locked\n')
  })
})

describe('pack license', () => {
  it('imports a license once, owner-only, and reports its verdict', async () => {
    await writeFile(join(work, 'lic.json'), license(['pack-design']))
    expect(await run(['license', 'import', 'lic.json'])).toBe(0)
    expect(out).toMatch(/^Imported as \$NEXCORE_HOME\/data\/pack-gate\/licenses\/license-[0-9a-f]{16}\.json\n/u)
    expect(out).toContain('active, lic_001 for org_acme, grants pack-design, expires 2027-01-01T00:00:00.000Z')
    const files = await readdir(packLicenseDirectory(home))
    expect(files).toHaveLength(1)
    if (process.platform !== 'win32') expect((await stat(join(packLicenseDirectory(home), files[0] ?? ''))).mode & 0o777).toBe(0o600)
    out = ''
    expect(await run(['license', 'import', 'lic.json'])).toBe(0)
    expect(out).toMatch(/^Already imported as /u)
  })

  it('imports a license it cannot verify yet, and says why', async () => {
    await writeFile(join(work, 'lic.json'), license(['pack-design']))
    expect(await run(['license', 'import', 'lic.json'], { trustedIssuerKeys: [] })).toBe(0)
    expect(out).toContain('rejected (unknown-key)')
  })

  it('refuses a file that is not a license', async () => {
    await writeFile(join(work, 'notes.json'), '{"hello": 1}')
    expect(await run(['license', 'import', 'notes.json'])).toBe(1)
    expect(err).toContain('is not a license file')
    await expect(readdir(packLicenseDirectory(home))).rejects.toThrow()
  })

  it('reads a license from an absolute path with the real clock and environment', async () => {
    await writeFile(join(work, 'lic.json'), license(['pack-design'], '2999-01-01T00:00:00Z'))
    expect(await run(['license', 'import', join(work, 'lic.json')], { cwd: undefined, now: undefined, env: undefined })).toBe(0)
    expect(out).toContain('active, lic_001')
    expect(await run(['license', 'status'], { env: undefined })).toBe(0)
  })

  it('refuses a file too large to be a license', async () => {
    await writeFile(join(work, 'big.json'), Buffer.alloc(64 * 1024 * 3 + 1, 0x20))
    expect(await run(['license', 'import', 'big.json'])).toBe(1)
    expect(err).toBe('nexcore pack: big.json is too large to be a license file\n')
  })

  it('fails when the license directory cannot be listed', async () => {
    await writeFile(join(work, 'lic.json'), license(['pack-design']))
    await mkdir(join(packLicenseDirectory(home), '..'), { recursive: true })
    await writeFile(packLicenseDirectory(home), 'not a directory')
    expect(await run(['license', 'import', 'lic.json'])).toBe(1)
    expect(err).toContain('ENOTDIR')
  })

  it('shows a license whose grace has ended as expired', async () => {
    await writeFile(join(work, 'old.json'), license(['pack-old'], '2026-12-02T00:00:00Z'))
    expect(await run(['license', 'import', 'old.json'])).toBe(0)
    expect(out).toContain('expired, lic_001, grace ended 2026-12-09T00:00:00.000Z')
  })

  it('lists installed licenses with their verdicts', async () => {
    expect(await run(['license', 'status'])).toBe(0)
    expect(out).toBe('No license files in $NEXCORE_HOME/data/pack-gate/licenses.\n')
    await writeFile(join(work, 'old.json'), license(['pack-old'], '2026-12-08T00:00:00Z'))
    await run(['license', 'import', 'old.json'])
    out = ''
    expect(await run(['license', 'status'], { trustedIssuerKeys: [issuerKey.key] })).toBe(0)
    expect(out).toContain('License files in $NEXCORE_HOME/data/pack-gate/licenses:\n')
    expect(out).toContain('in grace, lic_001 grants pack-old, stops working 2026-12-15T00:00:00.000Z')
    out = ''
    await run(['license', 'status'], { trustedIssuerKeys: [] })
    expect(out).toContain('This build trusts no license issuer key yet')
  })
})

describe('usage', () => {
  it.each([
    [[], 2],
    [['--help'], 0],
    [['frobnicate'], 2],
    [['license'], 2],
    [['license', 'renew'], 2],
    [['list'], 2],
    [['list', '--index'], 2],
    [['list', '--index', 'a', '--index', 'b'], 2],
    [['list', '--index', 'a', '--force'], 2],
    [['install', '--index', 'index.json', '--profile', 'tui'], 2],
    [['remove', 'x'], 2],
  ])('exits %j with %i', async (args, code) => {
    expect(await run(args)).toBe(code)
  })
})
