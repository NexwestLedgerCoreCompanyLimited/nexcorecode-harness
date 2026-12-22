/**
 * Configuration of the ACP CLI adapter: one profile per provider route, each
 * naming the local CLI command that serves Agent Client Protocol over stdio.
 *
 * ```yaml
 * - id: llm-acp-cli
 *   name: '@nexcorecode/harness-llm-acp-cli'
 *   config:
 *     providers:
 *       opencode-cli:
 *         displayName: OpenCode (local CLI)
 *         command: opencode
 *         args: [acp]
 *         # Optional: pin the model the child starts with.
 *         model: opencode/deepseek-v4.1-flash-free
 *         # Auto-answer the child's permission prompts.
 *         permission: reject
 * ```
 *
 * @module @nexcorecode/harness-llm-acp-cli/config
 */

import z from '@nexcorecode/schemastery'

/** How the adapter answers the child's `session/request_permission` prompts. */
export type AcpPermissionPolicy = 'allow' | 'reject'

/** One provider route served by a local CLI agent. */
export interface AcpCliProviderProfile {
  /** Human-readable provider name for selectors; the route key when absent. */
  displayName?: string
  /** The executable to spawn (default `opencode`). */
  command?: string
  /** Arguments passed to {@link command} (default `['acp']`). */
  args?: string[]
  /**
   * Working directory for the child process and its ACP session. Absent uses
   * the launching process's directory, so the child sees the same workspace.
   */
  cwd?: string
  /**
   * Model id the child session starts with, matched against the session's
   * `model` config option values (`provider/model`). Absent keeps the child's
   * own default.
   */
  model?: string
  /**
   * How to auto-answer the child's permission prompts: `reject` (default)
   * declines every prompt, `allow` selects the first allow option. No prompt is
   * surfaced to a human.
   */
  permission?: AcpPermissionPolicy
  /**
   * Extra environment variables for the child, forwarded on top of a
   * credential-scrubbed copy of the parent env.
   */
  env?: Record<string, string>
  /** Grace period (ms) for the child's EOF-driven quiesce on teardown. */
  disposeEofGraceMs?: number
  /** Termination-escalation grace (ms) after the EOF window. */
  disposeGraceMs?: number
  /** Bound (ms) on one CLI round trip (spawn, initialize, session/new). */
  startupTimeoutMs?: number
}

/** Plugin config: one profile per provider route. */
export interface Config {
  /**
   * Provider routes by key. Each key is the route name a request selects with
   * `GenerateOptions.provider`, and its value names the local CLI that serves
   * it. Empty mounts the adapter with zero routes.
   */
  providers?: Record<string, AcpCliProviderProfile>
}

/** Default `command` of a profile. */
export const DEFAULT_COMMAND = 'opencode'
/** Default `args` of a profile. */
export const DEFAULT_ARGS: readonly string[] = ['acp']
/** EOF grace for child flush and nested-process teardown. */
export const DEFAULT_DISPOSE_EOF_GRACE_MS = 6_000
/** Default POSIX grace between SIGTERM and SIGKILL on dispose. */
export const DEFAULT_DISPOSE_GRACE_MS = 3_000
/** Default bound on one CLI round trip. */
export const DEFAULT_STARTUP_TIMEOUT_MS = 60_000

const profile = z.object({
  displayName: z.string(),
  command: z.string().default(DEFAULT_COMMAND),
  args: z.array(z.string()).default([...DEFAULT_ARGS]),
  cwd: z.string(),
  model: z.string(),
  permission: z.union(['allow', 'reject'] as const).default('reject'),
  env: z.dict(z.string()).default({}),
  disposeEofGraceMs: z.number().default(DEFAULT_DISPOSE_EOF_GRACE_MS),
  disposeGraceMs: z.number().default(DEFAULT_DISPOSE_GRACE_MS),
  startupTimeoutMs: z.number().default(DEFAULT_STARTUP_TIMEOUT_MS),
})

/** Config schema; schemastery fills every defaulted field before `apply` runs. */
export const Config: z<Config> = z.object({
  providers: z.dict(profile).default({}),
})

/** One profile after defaults were materialized. */
export interface ResolvedAcpCliProviderProfile {
  provider: string
  displayName: string
  command: string
  args: string[]
  cwd?: string
  model?: string
  permission: AcpPermissionPolicy
  env: Record<string, string>
  disposeEofGraceMs: number
  disposeGraceMs: number
  startupTimeoutMs: number
}

/**
 * Materialize one raw profile under its route key.
 * @param provider - route key.
 * @param raw - the profile as schemastery resolved it.
 * @returns the profile with its display name and process knobs resolved.
 */
export function resolveProfile(provider: string, raw: AcpCliProviderProfile): ResolvedAcpCliProviderProfile {
  for (const [name, value] of [
    ['disposeEofGraceMs', raw.disposeEofGraceMs],
    ['disposeGraceMs', raw.disposeGraceMs],
    ['startupTimeoutMs', raw.startupTimeoutMs],
  ] as const) {
    if (value !== undefined && (!Number.isFinite(value) || value <= 0)) {
      throw new Error(`llm-acp-cli: ${provider}.${name} must be a positive finite number`)
    }
  }
  if (raw.command !== undefined && raw.command.trim().length === 0) {
    throw new Error(`llm-acp-cli: ${provider}.command must not be empty`)
  }
  return {
    provider,
    displayName: raw.displayName ?? provider,
    command: raw.command ?? DEFAULT_COMMAND,
    args: raw.args ?? [...DEFAULT_ARGS],
    ...raw.cwd === undefined ? {} : { cwd: raw.cwd },
    ...raw.model === undefined ? {} : { model: raw.model },
    permission: raw.permission ?? 'reject',
    env: raw.env ?? {},
    disposeEofGraceMs: raw.disposeEofGraceMs ?? DEFAULT_DISPOSE_EOF_GRACE_MS,
    disposeGraceMs: raw.disposeGraceMs ?? DEFAULT_DISPOSE_GRACE_MS,
    startupTimeoutMs: raw.startupTimeoutMs ?? DEFAULT_STARTUP_TIMEOUT_MS,
  }
}
