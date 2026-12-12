// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited

/** `nexcore pack` reaches the Pack command with this build's keys and the plugin installer. */
import { afterEach, expect, it, vi } from 'vitest'
import { runPackCommand } from '@nexcorecode/harness-pack-cli'
import { runPlugin } from '../src/plugin.ts'
import { runPack } from '../src/pack.ts'

vi.mock('../src/plugin.ts', () => ({ runPlugin: vi.fn(async () => 0) }))
vi.mock('@nexcorecode/harness-pack-cli', async importOriginal => ({
  ...await importOriginal<typeof import('@nexcorecode/harness-pack-cli')>(),
  runPackCommand: vi.fn(async () => 0),
}))

afterEach(() => { vi.clearAllMocks() })

function installer() {
  const context = vi.mocked(runPackCommand).mock.calls[0]?.[1]
  if (context?.installer === undefined) throw new Error('no installer')
  return context.installer
}

it('passes the arguments with no trusted keys in this build', async () => {
  expect(await runPack(['license', 'status'])).toBe(0)
  const [args, context] = vi.mocked(runPackCommand).mock.calls[0] ?? []
  expect(args).toEqual(['license', 'status'])
  expect(context?.trustedIndexKeys).toEqual([])
  expect(context?.trustedIssuerKeys).toEqual([])
})

it('installs and removes through nexcore plugin, with the index registry when it names one', async () => {
  const packageManager = { command: 'pnpm' } as never
  await runPack(['install'], { packageManager })
  await installer().install({ spec: '@jane/pack-notes@0.1.0', registry: 'https://registry.example' }, 'tui')
  expect(runPlugin).toHaveBeenLastCalledWith('tui', ['add', '--registry', 'https://registry.example', '@jane/pack-notes@0.1.0'], packageManager)
  await installer().install({ spec: '@jane/pack-notes@0.1.0' }, 'tui')
  expect(runPlugin).toHaveBeenLastCalledWith('tui', ['add', '@jane/pack-notes@0.1.0'], packageManager)
  await installer().remove('@jane/pack-notes', 'tui')
  expect(runPlugin).toHaveBeenLastCalledWith('tui', ['remove', '@jane/pack-notes'], packageManager)
})

it('keeps the Desktop profile for the Desktop application', async () => {
  await runPack(['install'])
  await expect(installer().install({ spec: 'x@1.0.0' }, 'Desktop')).rejects.toThrow('managed exclusively by the Electron application')
  expect(runPlugin).not.toHaveBeenCalled()
  vi.mocked(runPackCommand).mockClear()
  await runPack(['install'], { manageDesktopProfile: true })
  await installer().remove('x', 'Desktop')
  expect(runPlugin).toHaveBeenLastCalledWith('desktop', ['remove', 'x'], undefined)
})
