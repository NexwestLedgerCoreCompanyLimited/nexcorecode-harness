// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

import { describe, expect, it } from 'vitest'
import { applyNexcoreEnvAliases, NEXCORE_ENV_ALIASES } from '../src/nexcore-env.ts'

describe('applyNexcoreEnvAliases', () => {
  it('copies a set NEXCORE_* option onto its DSH_* name', () => {
    const env: NodeJS.ProcessEnv = { NEXCORE_PERMISSION_MODE: 'acceptEdits', NEXCORE_WEB_SEARCH_PROVIDER: 'exa' }
    expect(applyNexcoreEnvAliases(env)).toEqual(['DSH_PERMISSION_MODE', 'DSH_WEB_SEARCH_PROVIDER'])
    expect(env.DSH_PERMISSION_MODE).toBe('acceptEdits')
    expect(env.DSH_WEB_SEARCH_PROVIDER).toBe('exa')
  })

  it('lets NEXCORE_* outrank a DSH_* value in the same environment', () => {
    const env: NodeJS.ProcessEnv = { NEXCORE_TELEMETRY_MODE: 'OFF', DSH_TELEMETRY_MODE: 'FEEDBACK_ONLY' }
    applyNexcoreEnvAliases(env)
    expect(env.DSH_TELEMETRY_MODE).toBe('OFF')
  })

  it('treats an empty or whitespace-only NEXCORE_* value as unset', () => {
    const env: NodeJS.ProcessEnv = { NEXCORE_SYSTEM_PROMPT: '', NEXCORE_CONTEXT_WINDOW: '  ', DSH_CONTEXT_WINDOW: '200000' }
    expect(applyNexcoreEnvAliases(env)).toEqual([])
    expect(env).toEqual({ NEXCORE_SYSTEM_PROMPT: '', NEXCORE_CONTEXT_WINDOW: '  ', DSH_CONTEXT_WINDOW: '200000' })
  })

  it('leaves names outside the list alone', () => {
    const env: NodeJS.ProcessEnv = { NEXCORE_HOME: '/tmp/home', NEXCORE_SESSION_ID: 'abc', NEXCORE_WEB_URL: 'http://x' }
    expect(applyNexcoreEnvAliases(env)).toEqual([])
    expect(env).toEqual({ NEXCORE_HOME: '/tmp/home', NEXCORE_SESSION_ID: 'abc', NEXCORE_WEB_URL: 'http://x' })
  })

  it('lists each option once, in sorted order', () => {
    expect([...NEXCORE_ENV_ALIASES].sort()).toEqual([...new Set(NEXCORE_ENV_ALIASES)])
  })
})
