// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

/**
 * `NEXCORE_*` names for the user-set `DSH_*` launch options.
 * @module @nexcorecode/harness-app-boot/nexcore-env
 */

/**
 * Launch options a person sets in the environment, without their prefix.
 * Each one is read as `DSH_<NAME>` by a bundle patch or a plugin of the
 * launched profile; `NEXCORE_<NAME>` is its new name. `NEXCORE_HOME` and
 * `NEXCORE_AGENTS_HOME` are resolved by the home-path helpers instead.
 * Names that agent shells receive, and the handshake, build and test
 * variables that the harness sets for itself, keep only their `DSH_*` name.
 */
export const NEXCORE_ENV_ALIASES = [
  'CONTEXT_WINDOW',
  'CUA_CONSENT',
  'CUA_WORKSPACE',
  'PERMISSION_MODE',
  'SYSTEM_PROMPT',
  'TELEMETRY_DISABLED',
  'TELEMETRY_MODE',
  'TELEMETRY_OTLP_URL',
  'WEB_FETCH_PROVIDER',
  'WEB_SEARCH_PROVIDER',
] as const

/**
 * Copy each set `NEXCORE_<NAME>` launch option onto its legacy `DSH_<NAME>`,
 * which the profile reads. A set `NEXCORE_<NAME>` takes precedence over a
 * `DSH_<NAME>` in the same environment, as `NEXCORE_HOME` does over `DSH_HOME`.
 * An empty or whitespace-only value is treated as unset and changes nothing.
 * @param env - environment to update in place; omission updates `process.env`.
 * @returns the legacy names that were set, in {@link NEXCORE_ENV_ALIASES} order.
 */
export function applyNexcoreEnvAliases(env: NodeJS.ProcessEnv = process.env): string[] {
  const applied: string[] = []
  for (const name of NEXCORE_ENV_ALIASES) {
    const value = env[`NEXCORE_${name}`]
    if (value === undefined || value.trim().length === 0) continue
    env[`DSH_${name}`] = value
    applied.push(`DSH_${name}`)
  }
  return applied
}
