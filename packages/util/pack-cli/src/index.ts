// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.0
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

/**
 * The `nexcore pack` command: list Packs from a signed index, install and
 * remove them in a profile, and import and inspect license files.
 *
 * The command is a library so the CLI only wires it up: printing, the clock,
 * the trusted keys and the package installer all come from the caller.
 * Installing and removing are delegated to the caller's installer, which in
 * the CLI is the existing `nexcore plugin` machinery.
 *
 * @module @nexcorecode/harness-pack-cli
 */

import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFileAtomic } from '@nexcorecode/harness-atomic-write'
import {
  MAX_LICENSE_FILE_LENGTH,
  decideEntitlement,
  verifyLicenseFile,
  type LicenseVerdict,
  type TrustedKey,
} from '@nexcorecode/harness-pack-entitlement'
import {
  DEFAULT_CLOCK_SKEW_MS,
  DEFAULT_GRACE_MS,
  LICENSE_FILE_EXTENSION,
  packLicenseDirectory,
  packLicenseDirectoryDisplay,
  readInstalledLicenses,
} from '@nexcorecode/harness-pack-gate'
import {
  isPaidListing,
  readSignedPackIndex,
  type PackIndex,
  type PackIndexPlugin,
  type PackIndexVersion,
  type TrustedIndexKey,
} from '@nexcorecode/harness-pack-index'
import type { PackPermissions } from '@nexcorecode/harness-pack-manifest'
import { marketInstallTarget, type MarketInstallTarget } from '@nexcorecode/harness-plugin-market-index'

/**
 * Index keys this build trusts. Empty until the owner creates the index
 * signing key pair; with no key every index is refused as `unknown-key`.
 */
export const NEXCORE_INDEX_KEYS: readonly TrustedIndexKey[] = []

/**
 * License issuer keys this build trusts. Empty until the owner creates the
 * issuer key pair; with no key every license verifies as `unknown-key`.
 */
export const NEXCORE_ISSUER_KEYS: readonly TrustedKey[] = []

/** Installs and removes packages in a profile; the CLI backs it with `nexcore plugin`. */
export interface PackInstaller {
  /**
   * Install one exact version.
   * @param target - Install spec and optional registry from the index.
   * @param profile - Profile to install into.
   * @returns The exit code to report.
   */
  install(target: MarketInstallTarget, profile: string): Promise<number>
  /**
   * Remove a package.
   * @param name - npm package name.
   * @param profile - Profile to remove it from.
   * @returns The exit code to report.
   */
  remove(name: string, profile: string): Promise<number>
}

/** What `runPackCommand` needs from its caller. */
export interface PackCommandContext {
  /** Writes standard output. */
  stdout: (text: string) => void
  /** Writes standard error. */
  stderr: (text: string) => void
  /** Index keys to accept. */
  trustedIndexKeys: readonly TrustedIndexKey[]
  /** License issuer keys to accept. */
  trustedIssuerKeys: readonly TrustedKey[]
  /** Installs and removes packages; without it `install` and `remove` are refused. */
  installer?: PackInstaller | undefined
  /** Harness home override; omission resolves `$NEXCORE_HOME`, `$DSH_HOME`, then the default home. */
  home?: string | undefined
  /** Environment used to show the license directory; defaults to `process.env`. */
  env?: Record<string, string | undefined> | undefined
  /** The current time; defaults to the system clock. */
  now?: Date | undefined
  /** Directory relative paths resolve against; defaults to `process.cwd()`. */
  cwd?: string | undefined
}

/** Upper bound on an index file read from disk, in bytes; matches the index's own text limit with UTF-8 slack. */
const MAX_INDEX_BYTES = 3 * 8 * 1024 * 1024

const USAGE = `usage:
  nexcore pack list --index <file>
  nexcore pack install <name>[@<version>] --index <file> --profile <name> [--yes]
  nexcore pack remove <name> --profile <name>
  nexcore pack license import <file>
  nexcore pack license status
`

class UsageError extends Error {}

/**
 * Run one `nexcore pack` command.
 * @param args - Arguments after `pack`.
 * @param context - Output, keys, installer and environment.
 * @returns The process exit code: 0 on success, 1 on a refusal or failure, 2 on a usage error.
 */
export async function runPackCommand(args: readonly string[], context: PackCommandContext): Promise<number> {
  try {
    const [command, ...rest] = args
    switch (command) {
      case 'list':
        return await list(parseOptions(rest, ['index'], []), context)
      case 'install':
        return await install(parseOptions(rest, ['index', 'profile'], ['yes']), context)
      case 'remove':
        return await remove(parseOptions(rest, ['profile'], []), context)
      case 'license': {
        const [subcommand, ...licenseArgs] = rest
        if (subcommand === 'import') return await importLicense(parseOptions(licenseArgs, [], []), context)
        if (subcommand === 'status') return await licenseStatus(parseOptions(licenseArgs, [], []), context)
        throw new UsageError(subcommand === undefined ? 'license needs import or status' : `unknown license command "${subcommand}"`)
      }
      case undefined:
      case '-h':
      case '--help':
        context.stdout(USAGE)
        return command === undefined ? 2 : 0
      default:
        throw new UsageError(`unknown pack command "${command}"`)
    }
  } catch (error) {
    if (error instanceof UsageError) {
      context.stderr(`nexcore pack: ${error.message}\n${USAGE}`)
      return 2
    }
    context.stderr(`nexcore pack: ${error instanceof Error ? error.message : String(error)}\n`)
    return 1
  }
}

interface ParsedOptions {
  positionals: string[]
  values: Map<string, string>
  flags: Set<string>
}

function parseOptions(args: readonly string[], valueNames: readonly string[], flagNames: readonly string[]): ParsedOptions {
  const parsed: ParsedOptions = { positionals: [], values: new Map(), flags: new Set() }
  const queue = [...args]
  for (let argument = queue.shift(); argument !== undefined; argument = queue.shift()) {
    if (!argument.startsWith('--')) {
      parsed.positionals.push(argument)
      continue
    }
    const [name = '', inline] = argument.slice(2).split(/=(.*)/su, 2)
    if (flagNames.includes(name) && inline === undefined) {
      parsed.flags.add(name)
    } else if (valueNames.includes(name)) {
      const value = inline ?? queue.shift()
      if (value === undefined || value === '') throw new UsageError(`--${name} needs a value`)
      if (parsed.values.has(name)) throw new UsageError(`--${name} given twice`)
      parsed.values.set(name, value)
    } else {
      throw new UsageError(`unknown option ${argument}`)
    }
  }
  return parsed
}

function required(options: ParsedOptions, name: string): string {
  const value = options.values.get(name)
  if (value === undefined) throw new UsageError(`--${name} is required`)
  return value
}

function positionals(options: ParsedOptions, count: number, what: string): string[] {
  if (options.positionals.length !== count) throw new UsageError(`expected ${what}`)
  return options.positionals
}

async function readIndex(file: string, context: PackCommandContext): Promise<PackIndex> {
  const path = resolve(context.cwd ?? process.cwd(), file)
  const bytes = await readFile(path)
  if (bytes.length > MAX_INDEX_BYTES) throw new Error(`the index file ${file} is too large`)
  const indexUrl = pathToFileURL(path).href
  const result = readSignedPackIndex(bytes.toString('utf8'), { trustedKeys: context.trustedIndexKeys, indexUrl })
  if (!result.ok) {
    const hint = result.reason === 'unknown-key' && context.trustedIndexKeys.length === 0
      ? ' This build trusts no index key yet.'
      : ''
    throw new Error(`the index ${file} was refused (${result.reason}): ${result.message}.${hint}`)
  }
  return result.index
}

async function licenseVerdicts(context: PackCommandContext): Promise<LicenseVerdict[]> {
  const installed = await readInstalledLicenses({ trustedKeys: context.trustedIssuerKeys, home: context.home, now: context.now })
  return installed.map(entry => entry.verdict)
}

function priceLabel(plugin: PackIndexPlugin): string {
  if (!isPaidListing(plugin)) return 'free'
  const price = plugin.pack?.price === undefined ? 'paid' : plugin.pack.price
  return `${price}, needs "${String(plugin.pack?.entitlement)}"`
}

async function list(options: ParsedOptions, context: PackCommandContext): Promise<number> {
  positionals(options, 0, 'no arguments')
  const index = await readIndex(required(options, 'index'), context)
  const packs = index.plugins.filter(plugin => plugin.pack !== undefined)
  if (packs.length === 0) {
    context.stdout('No Packs in this index.\n')
    return 0
  }
  const verdicts = packs.some(isPaidListing) ? await licenseVerdicts(context) : []
  for (const plugin of packs) {
    const latest = plugin.versions[0]
    const publisher = plugin.pack?.publisher
    const verified = publisher?.verified === true ? ', verified' : ''
    let licensed = ''
    if (isPaidListing(plugin)) {
      const decision = decideEntitlement(verdicts, { pack: plugin.name, entitlement: String(plugin.pack?.entitlement), remedy: '' })
      licensed = decision.granted ? ', licensed' : ', not licensed'
    }
    context.stdout(`${plugin.name}@${String(latest?.version)}  by ${String(publisher?.name)} (${String(publisher?.id)}${verified})  ${priceLabel(plugin)}${licensed}\n`)
  }
  return 0
}

function splitSpec(spec: string): { name: string; version?: string | undefined } {
  const at = spec.indexOf('@', 1)
  if (at === -1) return { name: spec }
  return { name: spec.slice(0, at), version: spec.slice(at + 1) }
}

function permissionLines(permissions: PackPermissions): string[] {
  return [
    `filesystem: ${permissions.filesystem}`,
    ...permissions.network.map(host => `network: ${host}`),
    ...permissions.secrets.map(secret => `secret: ${secret}`),
  ]
}

function pickVersion(plugin: PackIndexPlugin, version: string | undefined): PackIndexVersion {
  const found = version === undefined ? plugin.versions[0] : plugin.versions.find(entry => entry.version === version)
  if (found === undefined) {
    const known = plugin.versions.map(entry => entry.version).join(', ')
    throw new Error(`${plugin.name} has no version ${String(version)} in the index; it lists ${known}`)
  }
  return found
}

async function install(options: ParsedOptions, context: PackCommandContext): Promise<number> {
  const [spec = ''] = positionals(options, 1, 'one Pack name, optionally with @version')
  const index = await readIndex(required(options, 'index'), context)
  const profile = required(options, 'profile')
  const { name, version } = splitSpec(spec)
  const plugin = index.plugins.find(entry => entry.name === name)
  if (plugin === undefined) throw new Error(`${name} is not in the index`)
  if (plugin.pack === undefined) throw new Error(`${name} is a plugin, not a Pack; install it with nexcore plugin`)
  const chosen = pickVersion(plugin, version)
  const details = chosen.pack
  /* v8 ignore next -- parsePackIndex requires pack details on every version of a Pack */
  if (details === undefined) throw new Error(`${name}@${chosen.version} has no Pack details in the index`)
  if (isPaidListing(plugin)) {
    const decision = decideEntitlement(await licenseVerdicts(context), {
      pack: name,
      entitlement: String(plugin.pack.entitlement),
      remedy: 'Import a license with: nexcore pack license import <file>',
    })
    if (!decision.granted) {
      context.stderr(`nexcore pack: ${decision.message}\n`)
      return 1
    }
  }
  context.stdout(`${name}@${chosen.version} by ${plugin.pack.publisher.name} asks for:\n`)
  for (const line of permissionLines(details.permissions)) context.stdout(`  ${line}\n`)
  if (!options.flags.has('yes')) {
    context.stdout('Nothing was installed. Run the same command with --yes to install it with these permissions.\n')
    return 1
  }
  if (context.installer === undefined) throw new Error('installing is not available here')
  return await context.installer.install(marketInstallTarget(name, chosen), profile)
}

async function remove(options: ParsedOptions, context: PackCommandContext): Promise<number> {
  const [name = ''] = positionals(options, 1, 'one Pack name')
  const profile = required(options, 'profile')
  if (context.installer === undefined) throw new Error('removing is not available here')
  return await context.installer.remove(name, profile)
}

function verdictLine(verdict: LicenseVerdict): string {
  switch (verdict.status) {
    case 'active':
      return `active, ${verdict.license.licenseId} for ${verdict.license.licensee}, grants ${verdict.license.entitlements.join(', ')}, expires ${verdict.license.expiresAt.toISOString()}`
    case 'grace':
      return `in grace, ${verdict.license.licenseId} grants ${verdict.license.entitlements.join(', ')}, stops working ${verdict.graceEndsAt.toISOString()}`
    case 'expired':
      return `expired, ${verdict.license.licenseId}, grace ended ${verdict.graceEndedAt.toISOString()}`
    case 'rejected':
      return `rejected (${verdict.reason}): ${verdict.detail}`
  }
}

async function importLicense(options: ParsedOptions, context: PackCommandContext): Promise<number> {
  const [file = ''] = positionals(options, 1, 'one license file')
  const bytes = await readFile(resolve(context.cwd ?? process.cwd(), file))
  if (bytes.length > MAX_LICENSE_FILE_LENGTH * 3) throw new Error(`${file} is too large to be a license file`)
  const text = bytes.toString('utf8')
  const verdict = verifyLicenseFile(text, {
    trustedKeys: context.trustedIssuerKeys,
    now: context.now ?? new Date(),
    graceMs: DEFAULT_GRACE_MS,
    clockSkewMs: DEFAULT_CLOCK_SKEW_MS,
  })
  if (verdict.status === 'rejected' && ['too-large', 'malformed', 'unsupported-format'].includes(verdict.reason)) {
    context.stderr(`nexcore pack: ${file} is not a license file (${verdict.reason}): ${verdict.detail}\n`)
    return 1
  }
  const directory = packLicenseDirectory(context.home)
  const target = `license-${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}${LICENSE_FILE_EXTENSION}`
  const existing = await readdir(directory).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [] as string[]
    throw error
  })
  const shown = `${packLicenseDirectoryDisplay(context.home, context.env ?? process.env)}/${target}`
  if (existing.includes(target)) {
    context.stdout(`Already imported as ${shown}\n`)
  } else {
    await writeFileAtomic(join(directory, target), bytes, { mode: 0o600, dirMode: 0o700 })
    context.stdout(`Imported as ${shown}\n`)
  }
  context.stdout(`  ${verdictLine(verdict)}\n`)
  return 0
}

async function licenseStatus(options: ParsedOptions, context: PackCommandContext): Promise<number> {
  positionals(options, 0, 'no arguments')
  const installed = await readInstalledLicenses({ trustedKeys: context.trustedIssuerKeys, home: context.home, now: context.now })
  const shown = packLicenseDirectoryDisplay(context.home, context.env ?? process.env)
  if (installed.length === 0) {
    context.stdout(`No license files in ${shown}.\n`)
    return 0
  }
  context.stdout(`License files in ${shown}:\n`)
  for (const entry of installed) context.stdout(`  ${entry.file}: ${verdictLine(entry.verdict)}\n`)
  if (context.trustedIssuerKeys.length === 0) context.stdout('This build trusts no license issuer key yet, so no license can be active.\n')
  return 0
}
