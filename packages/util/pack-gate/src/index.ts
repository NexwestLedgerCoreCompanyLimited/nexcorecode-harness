// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

/**
 * The entitlement gate a Pack loader runs before it mounts a Pack.
 *
 * A free Pack passes without touching the disk, so the free core never needs
 * an account or a license. A paid Pack, one whose manifest declares
 * `license.entitlement`, passes only when a license file installed under the
 * NexCoreCode home is signed by a trusted issuer key and grants that
 * entitlement. Every other outcome is a refusal whose message names the Pack,
 * the entitlement, what was wrong with each installed license file and where
 * to put a license.
 *
 * @module @nexcorecode/harness-pack-gate
 */

import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { dshHomeDisplay, dshPath, resolveDshHome } from '@nexcorecode/harness-home-paths'
import {
  MAX_LICENSE_FILE_LENGTH,
  decideEntitlement,
  verifyLicenseFile,
  type LicenseVerdict,
  type TrustedKey,
} from '@nexcorecode/harness-pack-entitlement'
import type { PackManifest } from '@nexcorecode/harness-pack-manifest'

/** Path segments of the license directory under the home's `data` category. */
export const PACK_LICENSE_DIR_SEGMENTS: readonly string[] = ['pack-gate', 'licenses']

/** Only files with this extension in the license directory are read. */
export const LICENSE_FILE_EXTENSION = '.json'

/** Upper bound on the license files read from the directory; the rest are reported, not read. */
export const MAX_LICENSE_FILES = 256

/** How long an expired license keeps its entitlements while it waits for a refresh: 7 days. */
export const DEFAULT_GRACE_MS = 7 * 24 * 60 * 60 * 1000

/** How far a license's `issuedAt` may lie in the future: 5 minutes. */
export const DEFAULT_CLOCK_SKEW_MS = 5 * 60 * 1000

/** A UTF-8 file larger than this many bytes cannot fit in {@link MAX_LICENSE_FILE_LENGTH} code units. */
const MAX_LICENSE_FILE_BYTES = MAX_LICENSE_FILE_LENGTH * 3

/** The verdict for one installed license file. */
export interface InstalledLicense {
  /** File name inside the license directory. */
  file: string
  verdict: LicenseVerdict
}

/** Where to find license files and how to verify them. */
export interface LicenseDirectoryOptions {
  /** Issuer keys to accept. An empty list refuses every paid Pack. */
  trustedKeys: readonly TrustedKey[]
  /** Harness home override; omission resolves `$NEXCORE_HOME`, `$DSH_HOME`, then the default home. */
  home?: string | undefined
  /** The current time; defaults to the system clock. */
  now?: Date | undefined
  /** Grace period after expiry; defaults to {@link DEFAULT_GRACE_MS}. */
  graceMs?: number | undefined
  /** Allowed clock skew for `issuedAt`; defaults to {@link DEFAULT_CLOCK_SKEW_MS}. */
  clockSkewMs?: number | undefined
}

/** The gate's decision for one Pack. */
export type PackGateDecision =
  | { allowed: true; paid: false }
  | { allowed: true; paid: true; licenseId: string; inGrace: boolean; warning?: string }
  | { allowed: false; paid: true; message: string }

/**
 * The absolute license directory under a harness home. It is not created.
 * @param home - Harness home override; omission resolves the home from the environment.
 * @returns The directory path.
 */
export function packLicenseDirectory(home?: string): string {
  return dshPath({ category: 'data', dshHome: home }, ...PACK_LICENSE_DIR_SEGMENTS)
}

/**
 * The license directory as a user sees it, such as `~/.nexcore/data/pack-gate/licenses`,
 * never as an absolute machine path.
 * @param home - Harness home override; omission resolves the home from the environment.
 * @param env - Environment used to name the home variable.
 * @returns The display path.
 */
export function packLicenseDirectoryDisplay(
  home?: string,
  env: Record<string, string | undefined> = process.env,
): string {
  const label = dshHomeDisplay(resolveDshHome(home, env), env)
  return [label, 'data', ...PACK_LICENSE_DIR_SEGMENTS].join('/')
}

/**
 * Read and verify every license file installed in the license directory.
 *
 * Files are read in name order. A missing directory means no license is
 * installed. A file that cannot be read, or is too large to be a license, gets
 * a rejected verdict instead of stopping the others.
 * @param options - Trusted keys, home and verification policy.
 * @returns One entry per license file, plus a rejected entry when more than {@link MAX_LICENSE_FILES} are present.
 * @throws {Error} When the directory exists but cannot be listed.
 */
export async function readInstalledLicenses(options: LicenseDirectoryOptions): Promise<InstalledLicense[]> {
  const directory = packLicenseDirectory(options.home)
  const names = await licenseFileNames(directory)
  const verify = {
    trustedKeys: options.trustedKeys,
    now: options.now ?? new Date(),
    graceMs: options.graceMs ?? DEFAULT_GRACE_MS,
    clockSkewMs: options.clockSkewMs ?? DEFAULT_CLOCK_SKEW_MS,
  }
  const installed: InstalledLicense[] = []
  for (const file of names.slice(0, MAX_LICENSE_FILES)) {
    const text = await readLicenseText(join(directory, file))
    const verdict = typeof text === 'string' ? verifyLicenseFile(text, verify) : text
    installed.push({ file, verdict })
  }
  const [firstSkipped, ...restSkipped] = names.slice(MAX_LICENSE_FILES)
  if (firstSkipped !== undefined) {
    const skipped = restSkipped.length + 1
    installed.push({
      file: firstSkipped,
      verdict: {
        status: 'rejected',
        reason: 'too-large',
        detail: `${String(skipped)} more license files were not read; the directory holds at most ${String(MAX_LICENSE_FILES)}`,
      },
    })
  }
  return installed
}

/**
 * Decide whether a Pack may be mounted.
 *
 * A free Pack is allowed without reading anything. A paid Pack is allowed when
 * an installed license grants its entitlement; a license in its grace period
 * allows it with a warning that names the date the grace period ends.
 * @param manifest - The Pack's validated manifest.
 * @param options - Trusted keys, home and verification policy.
 * @returns The decision; a refusal carries a message that tells the user what to do.
 * @throws {Error} When the license directory exists but cannot be listed.
 */
export async function gatePack(manifest: PackManifest, options: LicenseDirectoryOptions): Promise<PackGateDecision> {
  const entitlement = manifest.license.entitlement
  if (entitlement === undefined) return { allowed: true, paid: false }
  const installed = await readInstalledLicenses(options)
  const verdicts = installed.map(entry => entry.verdict)
  const where = packLicenseDirectoryDisplay(options.home)
  const decision = decideEntitlement(verdicts, {
    pack: `${manifest.name}@${manifest.version}`,
    entitlement,
    remedy: `Put a license file for it in ${where}, then load the Pack again.`,
  })
  if (!decision.granted) return { allowed: false, paid: true, message: decision.message }
  if (!decision.inGrace) return { allowed: true, paid: true, licenseId: decision.licenseId, inGrace: false }
  return {
    allowed: true,
    paid: true,
    licenseId: decision.licenseId,
    inGrace: true,
    warning: `License ${decision.licenseId} for ${manifest.name} has expired; the Pack keeps working until ${decision.graceEndsAt.toISOString()}. `
      + `Put a renewed license file in ${where}.`,
  }
}

async function licenseFileNames(directory: string): Promise<string[]> {
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return []
    throw new Error(`Cannot list the Pack license directory ${directory}`, { cause: error })
  }
  return entries
    .filter(entry => entry.isFile() && entry.name.endsWith(LICENSE_FILE_EXTENSION))
    .map(entry => entry.name)
    .sort()
}

async function readLicenseText(path: string): Promise<string | LicenseVerdict> {
  try {
    const { size } = await stat(path)
    if (size > MAX_LICENSE_FILE_BYTES) {
      return { status: 'rejected', reason: 'too-large', detail: `the file is ${String(size)} bytes` }
    }
    return await readFile(path, 'utf8')
  } catch (error) {
    return { status: 'rejected', reason: 'malformed', detail: `the file could not be read (${errorCode(error) ?? 'error'})` }
  }
}

function errorCode(error: unknown): string | undefined {
  return error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : undefined
}
