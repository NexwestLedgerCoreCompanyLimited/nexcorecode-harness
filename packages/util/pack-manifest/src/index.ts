// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.0
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

/**
 * NexCore Pack manifest format 1: the types of a `nexcore-pack.json` file,
 * validation that reports every invalid field by its path, and the check that
 * tells a loader whether an upgrade widens the permissions a user consented to.
 *
 * Validation only reads the manifest. Resolving component paths, checking the
 * harness version against `engines.nexcore` and verifying entitlements belong to
 * the Pack loader.
 *
 * @module @nexcorecode/harness-pack-manifest
 */

import semver from 'semver'

/** The only manifest format this package reads. */
export const PACK_MANIFEST_FORMAT = 1

/** File name of a Pack manifest at the root of a Pack package. */
export const PACK_MANIFEST_FILE = 'nexcore-pack.json'

/** Upper bound on a manifest's text, in UTF-16 code units, checked before parsing. */
export const MAX_PACK_MANIFEST_LENGTH = 256 * 1024

/** How much a Pack needs a model capability. */
export type ModelNeed = 'required' | 'preferred'

/** Filesystem access a Pack asks for, from least to most. */
export type FilesystemAccess = 'none' | 'read-only' | 'workspace-write' | 'full-access'

const FILESYSTEM_ORDER: readonly FilesystemAccess[] = ['none', 'read-only', 'workspace-write', 'full-access']

/** License declaration of a Pack. A Pack with an entitlement is a paid Pack. */
export interface PackLicense {
  /** SPDX expression or `LicenseRef-` identifier of the Pack's own license. */
  spdx: string
  /** Entitlement id a license file must grant before the Pack loads, such as `pack-design`. */
  entitlement?: string
}

/** Model capabilities a Pack relies on. */
export interface PackModelRequirements {
  toolCalling?: ModelNeed
  vision?: ModelNeed
  /** Smallest context window, in tokens, that the Pack supports. */
  minContextTokens?: number
}

/** What a Pack needs from its host. */
export interface PackRequirements {
  model?: PackModelRequirements
}

/** Permissions a user consents to on install and whenever an upgrade widens them. */
export interface PackPermissions {
  filesystem: FilesystemAccess
  /** Host names the Pack may reach; `*.` allows every subdomain of a host. Empty when omitted. */
  network: readonly string[]
  /** Names of the secrets the Pack may read, such as `OPENAI_API_KEY`. Empty when omitted. */
  secrets: readonly string[]
}

/** Relative paths of a Pack's components, each starting with `./`. */
export interface PackComponents {
  engine?: readonly string[]
  tools?: readonly string[]
  skills?: readonly string[]
  agents?: readonly string[]
  artifactTypes?: readonly string[]
  ui?: readonly string[]
  hooks?: string
  mcp?: string
  evals?: string
}

/** A validated `nexcore-pack.json`. */
export interface PackManifest {
  format: typeof PACK_MANIFEST_FORMAT
  /** npm package name of the Pack. */
  name: string
  /** Exact SemVer version, matching the package version. */
  version: string
  title: string
  description?: string
  license: PackLicense
  /** Compatible NexCoreCode versions as a SemVer range. */
  engines?: { nexcore: string }
  requires?: PackRequirements
  permissions: PackPermissions
  components: PackComponents
  /** Relative path of the Pack's configuration JSON Schema. */
  config?: string
}

/** One invalid field, named by its path such as `components.tools[0]`. */
export interface PackManifestIssue {
  path: string
  message: string
}

/** Outcome of validating a manifest: the manifest, or every issue found. */
export type PackManifestResult =
  | { ok: true; manifest: PackManifest }
  | { ok: false; issues: readonly PackManifestIssue[] }

const LIST_COMPONENTS = ['engine', 'tools', 'skills', 'agents', 'artifactTypes', 'ui'] as const
const PATH_COMPONENTS = ['hooks', 'mcp', 'evals'] as const
const TOP_LEVEL_FIELDS = new Set([
  'format', 'name', 'version', 'title', 'description', 'license', 'engines', 'requires', 'permissions', 'components',
  'config',
])

const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/u
const ENTITLEMENT = /^[a-z0-9](?:[a-z0-9.-]{0,62}[a-z0-9])?$/u
const SPDX = /^[A-Za-z0-9][A-Za-z0-9().+: -]{0,127}$/u
const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u
const SECRET_NAME = /^[A-Z][A-Z0-9_]{0,127}$/u
const MAX_TITLE_LENGTH = 80
const MAX_DESCRIPTION_LENGTH = 500
const MAX_PATH_LENGTH = 512

type Record_ = Record<string, unknown>

function isRecord(value: unknown): value is Record_ {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function describe(value: unknown): string {
  if (value === undefined) return 'nothing'
  if (Array.isArray(value)) return 'a list'
  if (value === null) return 'null'
  return typeof value === 'object' ? 'an object' : JSON.stringify(value)
}

class Collector {
  readonly issues: PackManifestIssue[] = []

  add(path: string, message: string): void {
    this.issues.push({ path, message })
  }

  unknownFields(value: Record_, path: string, known: ReadonlySet<string>): void {
    for (const key of Object.keys(value)) {
      if (!known.has(key)) this.add(path ? `${path}.${key}` : key, 'is not a known field')
    }
  }

  object(value: unknown, path: string): Record_ | undefined {
    if (isRecord(value)) return value
    this.add(path, `must be an object; found ${describe(value)}`)
    return undefined
  }

  text(value: unknown, path: string, maxLength: number): string | undefined {
    if (typeof value === 'string' && value.trim() !== '' && value.length <= maxLength) return value
    this.add(path, `must be non-empty text of at most ${String(maxLength)} characters; found ${describe(value)}`)
    return undefined
  }

  matching(value: unknown, path: string, pattern: RegExp, expected: string): string | undefined {
    if (typeof value === 'string' && pattern.test(value)) return value
    this.add(path, `must be ${expected}; found ${describe(value)}`)
    return undefined
  }

  oneOf<T extends string>(value: unknown, path: string, allowed: readonly T[]): T | undefined {
    if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) return value as T
    this.add(path, `must be one of ${allowed.map(item => `"${item}"`).join(', ')}; found ${describe(value)}`)
    return undefined
  }

  /** A list of unique strings, each checked by `item`; `undefined` stands for an omitted optional list. */
  list(
    value: unknown,
    path: string,
    item: (entry: unknown, entryPath: string) => string | undefined,
    options: { nonEmpty: boolean },
  ): string[] | undefined {
    if (!Array.isArray(value)) {
      this.add(path, `must be a list; found ${describe(value)}`)
      return undefined
    }
    if (options.nonEmpty && value.length === 0) {
      this.add(path, 'must list at least one entry')
      return undefined
    }
    const seen = new Set<string>()
    const result: string[] = []
    value.forEach((entry: unknown, index) => {
      const entryPath = `${path}[${String(index)}]`
      const checked = item(entry, entryPath)
      if (checked === undefined) return
      if (seen.has(checked)) this.add(entryPath, `repeats ${JSON.stringify(checked)}`)
      seen.add(checked)
      result.push(checked)
    })
    return result
  }

  relativePath(value: unknown, path: string, allowWildcard: boolean): string | undefined {
    const shape = allowWildcard
      ? 'a path inside the Pack that starts with "./", such as "./tools/*.tool.js"'
      : 'a path inside the Pack that starts with "./", without "*"'
    if (typeof value !== 'string' || !isRelativePackPath(value, allowWildcard)) {
      this.add(path, `must be ${shape}; found ${describe(value)}`)
      return undefined
    }
    return value
  }

  host(value: unknown, path: string): string | undefined {
    if (typeof value === 'string' && isHostPattern(value)) return value
    this.add(path, `must be a lowercase host name such as "api.example.com" or "*.example.com", without a scheme, port or path; found ${describe(value)}`)
    return undefined
  }
}

function isRelativePackPath(value: string, allowWildcard: boolean): boolean {
  if (!value.startsWith('./') || value.length > MAX_PATH_LENGTH || value.includes('\\')) return false
  if (value.includes('**') || (!allowWildcard && value.includes('*'))) return false
  const segments = value.slice(2).split('/')
  // A trailing slash names a directory, so only the last segment may be empty, and never the only one.
  const lastIndex = segments.length - 1
  return segments.every((segment, index) => {
    if (segment === '..' || segment === '.') return false
    return segment !== '' || (index === lastIndex && index > 0)
  })
}

function isHostPattern(value: string): boolean {
  const host = value.startsWith('*.') ? value.slice(2) : value
  if (host.length > 253) return false
  const labels = host.split('.')
  return labels.length >= 2 && labels.every(label => HOST_LABEL.test(label)) && !/^\d+$/u.test(host.slice(host.lastIndexOf('.') + 1))
}

function validateLicense(collector: Collector, value: unknown): PackLicense | undefined {
  const license = collector.object(value, 'license')
  if (!license) return undefined
  collector.unknownFields(license, 'license', new Set(['spdx', 'entitlement']))
  const spdx = collector.matching(license.spdx, 'license.spdx', SPDX, 'an SPDX expression or LicenseRef identifier')
  let entitlement: string | undefined
  if (license.entitlement !== undefined) {
    entitlement = collector.matching(
      license.entitlement,
      'license.entitlement',
      ENTITLEMENT,
      'a lowercase entitlement id such as "pack-design"',
    )
  }
  if (spdx === undefined) return undefined
  return entitlement === undefined ? { spdx } : { spdx, entitlement }
}

function validateRequires(collector: Collector, value: unknown): PackRequirements | undefined {
  const requires = collector.object(value, 'requires')
  if (!requires) return undefined
  collector.unknownFields(requires, 'requires', new Set(['model']))
  if (requires.model === undefined) return {}
  const model = collector.object(requires.model, 'requires.model')
  if (!model) return undefined
  collector.unknownFields(model, 'requires.model', new Set(['toolCalling', 'vision', 'minContextTokens']))
  const result: PackModelRequirements = {}
  const needs: readonly ModelNeed[] = ['required', 'preferred']
  for (const key of ['toolCalling', 'vision'] as const) {
    if (model[key] === undefined) continue
    const need = collector.oneOf(model[key], `requires.model.${key}`, needs)
    if (need !== undefined) result[key] = need
  }
  if (model.minContextTokens !== undefined) {
    const tokens = model.minContextTokens
    if (typeof tokens === 'number' && Number.isSafeInteger(tokens) && tokens > 0) {
      result.minContextTokens = tokens
    } else {
      collector.add('requires.model.minContextTokens', `must be a positive whole number; found ${describe(tokens)}`)
    }
  }
  return { model: result }
}

function validatePermissions(collector: Collector, value: unknown, path = 'permissions'): PackPermissions | undefined {
  const permissions = collector.object(value, path)
  if (!permissions) return undefined
  collector.unknownFields(permissions, path, new Set(['filesystem', 'network', 'secrets']))
  const filesystem = collector.oneOf(permissions.filesystem, `${path}.filesystem`, FILESYSTEM_ORDER)
  const network = permissions.network === undefined
    ? []
    : collector.list(permissions.network, `${path}.network`, (entry, entryPath) => collector.host(entry, entryPath), {
      nonEmpty: false,
    })
  const secrets = permissions.secrets === undefined
    ? []
    : collector.list(
      permissions.secrets,
      `${path}.secrets`,
      (entry, entryPath) => collector.matching(entry, entryPath, SECRET_NAME, 'an uppercase secret name such as "OPENAI_API_KEY"'),
      { nonEmpty: false },
    )
  if (filesystem === undefined || network === undefined || secrets === undefined) return undefined
  return { filesystem, network, secrets }
}

function validateComponents(collector: Collector, value: unknown): PackComponents | undefined {
  const components = collector.object(value, 'components')
  if (!components) return undefined
  collector.unknownFields(components, 'components', new Set<string>([...LIST_COMPONENTS, ...PATH_COMPONENTS]))
  const result: Record<string, unknown> = {}
  let valid = true
  for (const key of LIST_COMPONENTS) {
    if (components[key] === undefined) continue
    const paths = collector.list(
      components[key],
      `components.${key}`,
      (entry, path) => collector.relativePath(entry, path, true),
      { nonEmpty: true },
    )
    if (paths === undefined) valid = false
    else result[key] = paths
  }
  for (const key of PATH_COMPONENTS) {
    if (components[key] === undefined) continue
    const path = collector.relativePath(components[key], `components.${key}`, false)
    if (path === undefined) valid = false
    else result[key] = path
  }
  const declared = [...LIST_COMPONENTS, ...PATH_COMPONENTS].filter(key => components[key] !== undefined)
  if (declared.length === 0) {
    collector.add('components', `must declare at least one of ${[...LIST_COMPONENTS, ...PATH_COMPONENTS].join(', ')}`)
    return undefined
  }
  return valid ? result : undefined
}

/**
 * Validate a parsed `nexcore-pack.json` value.
 *
 * Every invalid or unknown field is reported, so an author can fix them in one
 * pass. On success, omitted `permissions.network` and `permissions.secrets`
 * read as empty lists; nothing else gets a default.
 * @param value - The parsed JSON value.
 * @returns The validated manifest, or every issue found.
 */
export function validatePackManifest(value: unknown): PackManifestResult {
  const collector = new Collector()
  if (!isRecord(value)) {
    collector.add('', `the manifest must be a JSON object; found ${describe(value)}`)
    return { ok: false, issues: collector.issues }
  }
  collector.unknownFields(value, '', TOP_LEVEL_FIELDS)

  if (value.format !== PACK_MANIFEST_FORMAT) {
    collector.add('format', `must be ${String(PACK_MANIFEST_FORMAT)}; found ${describe(value.format)}`)
  }
  const name = typeof value.name === 'string' && value.name.length <= 214 && PACKAGE_NAME.test(value.name)
    ? value.name
    : undefined
  if (name === undefined) {
    collector.add('name', `must be an npm package name such as "@acme/pack-charts"; found ${describe(value.name)}`)
  }
  const version = typeof value.version === 'string' && semver.valid(value.version) === value.version
    ? value.version
    : undefined
  if (version === undefined) {
    collector.add('version', `must be an exact SemVer version such as "1.2.0"; found ${describe(value.version)}`)
  }
  const title = collector.text(value.title, 'title', MAX_TITLE_LENGTH)
  const description = value.description === undefined
    ? undefined
    : collector.text(value.description, 'description', MAX_DESCRIPTION_LENGTH)
  const license = validateLicense(collector, value.license)

  let engines: { nexcore: string } | undefined
  if (value.engines !== undefined) {
    const record = collector.object(value.engines, 'engines')
    if (record) {
      collector.unknownFields(record, 'engines', new Set(['nexcore']))
      if (typeof record.nexcore === 'string' && semver.validRange(record.nexcore) !== null) {
        engines = { nexcore: record.nexcore }
      } else {
        collector.add('engines.nexcore', `must be a SemVer range such as ">=0.3 <1"; found ${describe(record.nexcore)}`)
      }
    }
  }
  const requires = value.requires === undefined ? undefined : validateRequires(collector, value.requires)
  const permissions = validatePermissions(collector, value.permissions)
  const components = validateComponents(collector, value.components)
  const config = value.config === undefined ? undefined : collector.relativePath(value.config, 'config', false)

  if (
    collector.issues.length > 0
    || name === undefined || version === undefined || title === undefined || license === undefined
    || permissions === undefined || components === undefined
  ) {
    return { ok: false, issues: collector.issues }
  }
  const manifest: PackManifest = { format: PACK_MANIFEST_FORMAT, name, version, title, license, permissions, components }
  if (description !== undefined) manifest.description = description
  if (engines !== undefined) manifest.engines = engines
  if (requires !== undefined) manifest.requires = requires
  if (config !== undefined) manifest.config = config
  return { ok: true, manifest }
}

/**
 * Parse and validate the text of a `nexcore-pack.json` file.
 * @param text - The file's text.
 * @returns The validated manifest, or the issues found; a size or JSON error is one issue at the empty path.
 */
export function parsePackManifestJson(text: string): PackManifestResult {
  if (text.length > MAX_PACK_MANIFEST_LENGTH) {
    return {
      ok: false,
      issues: [{ path: '', message: `the manifest is larger than ${String(MAX_PACK_MANIFEST_LENGTH)} characters` }],
    }
  }
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (error) {
    return { ok: false, issues: [{ path: '', message: `the manifest is not valid JSON: ${(error as Error).message}` }] }
  }
  return validatePackManifest(value)
}

/**
 * Whether a Pack is paid, meaning that it loads only with a license that grants its entitlement.
 * @param manifest - A validated manifest.
 * @returns True when the manifest declares `license.entitlement`.
 */
export function isPaidPack(manifest: PackManifest): boolean {
  return manifest.license.entitlement !== undefined
}

function hostCovered(host: string, granted: readonly string[]): boolean {
  return granted.some((pattern) => {
    if (pattern === host) return true
    if (!pattern.startsWith('*.')) return false
    const suffix = pattern.slice(1)
    return host.endsWith(suffix) && host.length > suffix.length
  })
}

/**
 * Validate a permissions object on its own, as an index entry or a consent record carries it.
 * @param value - The parsed permissions value.
 * @param path - Path prefix for issues, `permissions` by default.
 * @returns The permissions with omitted lists read as empty, or every issue found.
 */
export function validatePackPermissions(
  value: unknown,
  path = 'permissions',
): { ok: true; permissions: PackPermissions } | { ok: false; issues: readonly PackManifestIssue[] } {
  const collector = new Collector()
  const permissions = validatePermissions(collector, value, path)
  if (permissions === undefined || collector.issues.length > 0) return { ok: false, issues: collector.issues }
  return { ok: true, permissions }
}

/**
 * Whether a value is a valid entitlement id, such as `pack-design`.
 * @param value - The value to check.
 * @returns `true` for a lowercase id of 1 to 64 letters, digits, dots and hyphens that starts and ends with a letter or digit.
 */
export function isEntitlementId(value: unknown): value is string {
  return typeof value === 'string' && ENTITLEMENT.test(value)
}

/**
 * List what a new version's permissions add to the ones a user already consented to.
 *
 * A host is already covered when the earlier list has it, or has a `*.` pattern
 * that matches it. An empty result means the upgrade needs no new consent.
 * @param previous - Permissions the user consented to.
 * @param next - Permissions of the version being installed.
 * @returns One readable line per widened permission, in a stable order.
 */
export function widenedPermissions(previous: PackPermissions, next: PackPermissions): string[] {
  const widened: string[] = []
  if (FILESYSTEM_ORDER.indexOf(next.filesystem) > FILESYSTEM_ORDER.indexOf(previous.filesystem)) {
    widened.push(`filesystem: from ${previous.filesystem} to ${next.filesystem}`)
  }
  for (const host of next.network) {
    if (!hostCovered(host, previous.network)) widened.push(`network: ${host}`)
  }
  for (const secret of next.secrets) {
    if (!previous.secrets.includes(secret)) widened.push(`secret: ${secret}`)
  }
  return widened
}
