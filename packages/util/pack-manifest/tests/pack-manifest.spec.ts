// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

import { describe, expect, it } from 'vitest'
import {
  MAX_PACK_MANIFEST_LENGTH,
  isEntitlementId,
  isPaidPack,
  parsePackManifestJson,
  validatePackManifest,
  validatePackPermissions,
  widenedPermissions,
  type PackManifest,
  type PackManifestResult,
  type PackPermissions,
} from '../src/index.ts'

function base(): Record<string, unknown> {
  return {
    format: 1,
    name: '@nexcorecode/pack-design',
    version: '0.1.0',
    title: 'Design studio',
    license: { spdx: 'LicenseRef-NexCore-Commercial', entitlement: 'pack-design' },
    engines: { nexcore: '>=0.3 <1' },
    requires: { model: { toolCalling: 'required', vision: 'preferred', minContextTokens: 64000 } },
    permissions: { filesystem: 'workspace-write', network: ['fonts.googleapis.com'], secrets: [] },
    components: {
      engine: ['./engine/index.js'],
      tools: ['./tools/*.tool.js'],
      skills: ['./skills/design-landing-page'],
      hooks: './hooks.json',
      evals: './evals',
    },
    config: './config.schema.json',
  }
}

function valid(result: PackManifestResult): PackManifest {
  if (!result.ok) throw new Error(`expected a valid manifest: ${JSON.stringify(result.issues)}`)
  return result.manifest
}

function issuePaths(result: PackManifestResult): string[] {
  if (result.ok) throw new Error('expected issues')
  return result.issues.map(issue => issue.path)
}

describe('validatePackManifest', () => {
  it('accepts the manifest from the plan and keeps its fields', () => {
    const manifest = valid(validatePackManifest(base()))
    expect(manifest).toEqual(base())
    expect(isPaidPack(manifest)).toBe(true)
  })

  it('reads omitted network and secrets as empty lists and adds no other defaults', () => {
    const input = base()
    input.permissions = { filesystem: 'none' }
    delete input.engines
    delete input.requires
    delete input.config
    input.license = { spdx: 'MIT' }
    const manifest = valid(validatePackManifest(input))
    expect(manifest.permissions).toEqual({ filesystem: 'none', network: [], secrets: [] })
    expect(manifest).not.toHaveProperty('engines')
    expect(manifest).not.toHaveProperty('requires')
    expect(isPaidPack(manifest)).toBe(false)
  })

  it('reports every invalid field in one pass, by path', () => {
    const input = base()
    input.format = 2
    input.name = 'Pack Design'
    input.version = 'v1'
    input.title = '   '
    input.license = { spdx: 'MIT', entitlement: 'Pack Design' }
    input.engines = { nexcore: 'soon' }
    input.permissions = { filesystem: 'everything', network: ['https://example.com/x'], secrets: ['openai'] }
    expect(issuePaths(validatePackManifest(input))).toEqual([
      'format',
      'name',
      'version',
      'title',
      'license.entitlement',
      'engines.nexcore',
      'permissions.filesystem',
      'permissions.network[0]',
      'permissions.secrets[0]',
    ])
  })

  it('names unknown fields at every level', () => {
    const input = base()
    input.price = 5
    input.license = { spdx: 'MIT', seats: 3 }
    input.components = { tools: ['./tools/a.js'], themes: ['./themes'] }
    input.requires = { model: { toolCalling: 'required', reasoning: 'required' }, gpu: true }
    const result = validatePackManifest(input)
    expect(issuePaths(result)).toEqual(['price', 'license.seats', 'requires.gpu', 'requires.model.reasoning', 'components.themes'])
    if (!result.ok) expect(result.issues[0]?.message).toBe('is not a known field')
  })

  it('rejects component paths that leave the Pack or are not relative', () => {
    for (const path of ['/abs/tool.js', 'tools/a.js', './../escape.js', './a/../b.js', './a\\b.js', './**/x.js', './', './a//b']) {
      const input = base()
      input.components = { tools: [path] }
      expect(issuePaths(validatePackManifest(input)), path).toEqual(['components.tools[0]'])
    }
  })

  it('allows a wildcard only in list components', () => {
    const input = base()
    input.components = { tools: ['./tools/*.tool.js'], hooks: './hooks/*.json' }
    input.config = './*.json'
    expect(issuePaths(validatePackManifest(input))).toEqual(['components.hooks', 'config'])
  })

  it('requires at least one component and non-empty, unique component lists', () => {
    const none = base()
    none.components = {}
    expect(issuePaths(validatePackManifest(none))).toEqual(['components'])

    const empty = base()
    empty.components = { tools: [] }
    expect(issuePaths(validatePackManifest(empty))).toEqual(['components.tools'])

    const repeated = base()
    repeated.components = { skills: ['./skills/a', './skills/a'] }
    expect(issuePaths(validatePackManifest(repeated))).toEqual(['components.skills[1]'])
  })

  it('checks host names, wildcards and model requirements', () => {
    const hosts = base()
    hosts.permissions = {
      filesystem: 'read-only',
      network: ['*.example.com', 'api.example.com', 'localhost', '10.0.0.1', 'EXAMPLE.com', 'example.com:443'],
    }
    expect(issuePaths(validatePackManifest(hosts))).toEqual([
      'permissions.network[2]',
      'permissions.network[3]',
      'permissions.network[4]',
      'permissions.network[5]',
    ])

    const model = base()
    model.requires = { model: { toolCalling: 'maybe', minContextTokens: 1.5 } }
    expect(issuePaths(validatePackManifest(model))).toEqual(['requires.model.toolCalling', 'requires.model.minContextTokens'])
  })

  it.each([
    ['license', 'MIT', ['license'], 'must be an object; found "MIT"'],
    ['license', { spdx: '!MIT' }, ['license.spdx'], 'must be an SPDX expression or LicenseRef identifier; found "!MIT"'],
    ['engines', ['>=0.3'], ['engines'], 'must be an object; found a list'],
    ['requires', true, ['requires'], 'must be an object; found true'],
    ['requires', { model: null }, ['requires.model'], 'must be an object; found null'],
    ['permissions', undefined, ['permissions'], 'must be an object; found nothing'],
    ['permissions', { filesystem: 'none', network: 'example.com' }, ['permissions.network'], 'must be a list; found "example.com"'],
    ['components', [], ['components'], 'must be an object; found a list'],
    ['title', { text: 'Design' }, ['title'], 'must be non-empty text of at most 80 characters; found an object'],
  ])('reports %s set to the wrong kind of value', (field, value, paths, message) => {
    const input = base()
    input[field] = value
    const result = validatePackManifest(input)
    expect(issuePaths(result)).toEqual(paths)
    if (!result.ok) expect(result.issues[0]?.message).toBe(message)
  })

  it('keeps a description and accepts a requires block without model needs', () => {
    const input = base()
    input.description = 'Landing pages from a brief.'
    input.requires = {}
    const manifest = valid(validatePackManifest(input))
    expect(manifest.description).toBe('Landing pages from a brief.')
    expect(manifest.requires).toEqual({})
  })

  it('rejects a host name longer than DNS allows', () => {
    const input = base()
    input.permissions = { filesystem: 'none', network: [`${'a'.repeat(250)}.com`] }
    expect(issuePaths(validatePackManifest(input))).toEqual(['permissions.network[0]'])
  })

  it('rejects a value that is not an object', () => {
    for (const value of [null, [], 'pack', 3]) {
      expect(issuePaths(validatePackManifest(value))).toEqual([''])
    }
  })
})

describe('parsePackManifestJson', () => {
  it('parses valid JSON', () => {
    expect(valid(parsePackManifestJson(JSON.stringify(base()))).name).toBe('@nexcorecode/pack-design')
  })

  it('reports invalid JSON and oversized text as one issue', () => {
    const broken = parsePackManifestJson('{ "format": 1,')
    expect(broken.ok).toBe(false)
    if (!broken.ok) expect(broken.issues[0]?.message).toMatch(/^the manifest is not valid JSON: /u)

    const large = parsePackManifestJson(' '.repeat(MAX_PACK_MANIFEST_LENGTH + 1))
    expect(large).toEqual({
      ok: false,
      issues: [{ path: '', message: `the manifest is larger than ${String(MAX_PACK_MANIFEST_LENGTH)} characters` }],
    })
  })
})

describe('widenedPermissions', () => {
  const consented: PackPermissions = {
    filesystem: 'read-only',
    network: ['*.example.com', 'fonts.googleapis.com'],
    secrets: ['OPENAI_API_KEY'],
  }

  it('returns nothing when the new permissions stay inside the consented ones', () => {
    expect(widenedPermissions(consented, {
      filesystem: 'none',
      network: ['api.example.com', 'fonts.googleapis.com'],
      secrets: [],
    })).toEqual([])
  })

  it('lists each widened permission', () => {
    expect(widenedPermissions(consented, {
      filesystem: 'workspace-write',
      network: ['example.com', 'cdn.other.org', 'a.b.example.com'],
      secrets: ['OPENAI_API_KEY', 'GITHUB_TOKEN'],
    })).toEqual([
      'filesystem: from read-only to workspace-write',
      'network: example.com',
      'network: cdn.other.org',
      'secret: GITHUB_TOKEN',
    ])
  })
})

describe('validatePackPermissions', () => {
  it('returns permissions with empty lists filled in', () => {
    expect(validatePackPermissions({ filesystem: 'none' })).toEqual({
      ok: true,
      permissions: { filesystem: 'none', network: [], secrets: [] },
    })
  })

  it('names issues under the path it is given', () => {
    const result = validatePackPermissions({ filesystem: 'everything', extra: 1 }, '$.pack.permissions')
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.issues.map(issue => issue.path)).toEqual(expect.arrayContaining([
      '$.pack.permissions.filesystem',
      '$.pack.permissions.extra',
    ]))
  })
})

describe('isEntitlementId', () => {
  it('accepts the entitlement ids a manifest accepts and nothing else', () => {
    expect(isEntitlementId('pack-design')).toBe(true)
    expect(isEntitlementId('pack.design-pro')).toBe(true)
    expect(isEntitlementId('Pack Design')).toBe(false)
    expect(isEntitlementId('-pack')).toBe(false)
    expect(isEntitlementId(7)).toBe(false)
  })
})
