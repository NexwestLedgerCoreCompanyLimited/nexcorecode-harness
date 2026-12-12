// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

/**
 * `nexcore pack`: wires the Pack command to the terminal, this build's trusted
 * keys, and the `nexcore plugin` installer.
 * @module @nexcorecode/harness/pack
 */

import {
  NEXCORE_INDEX_KEYS,
  NEXCORE_ISSUER_KEYS,
  runPackCommand,
  type PackInstaller,
} from '@nexcorecode/harness-pack-cli'
import type { ProfileContext } from '@nexcorecode/harness-app-boot'
import { runPlugin } from './plugin.ts'

/** Installation-owned dependencies the Pack command passes on to the plugin installer. */
export interface RunPackOptions {
  /** Executable and environment for pnpm operations. */
  packageManager?: ProfileContext['packageManager'] | undefined
  /** Permit Desktop's installed carrier to manage its reserved profile. */
  manageDesktopProfile?: boolean | undefined
}

function checkProfile(profile: string, manageDesktopProfile: boolean | undefined): string {
  if (profile.toLowerCase() !== 'desktop') return profile
  if (manageDesktopProfile !== true) throw new Error('profile "desktop" is managed exclusively by the Electron application')
  return 'desktop'
}

/**
 * Run `nexcore pack` with the given arguments.
 * @param args - Arguments after `pack`.
 * @param options - Package manager and Desktop profile access supplied by the installation.
 * @returns The process exit code.
 */
export async function runPack(args: readonly string[], options: RunPackOptions = {}): Promise<number> {
  const installer: PackInstaller = {
    install: async (target, profile) => {
      const registry = target.registry === undefined ? [] : ['--registry', target.registry]
      return runPlugin(checkProfile(profile, options.manageDesktopProfile), ['add', ...registry, target.spec], options.packageManager)
    },
    remove: async (name, profile) => runPlugin(checkProfile(profile, options.manageDesktopProfile), ['remove', name], options.packageManager),
  }
  return runPackCommand(args, {
    stdout: (text) => { process.stdout.write(text) },
    stderr: (text) => { process.stderr.write(text) },
    trustedIndexKeys: NEXCORE_INDEX_KEYS,
    trustedIssuerKeys: NEXCORE_ISSUER_KEYS,
    installer,
  })
}
