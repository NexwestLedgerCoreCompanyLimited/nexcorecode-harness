import { Context } from '@nexcorecode/cordis'
import { describe, expect, it, onTestFinished } from 'vitest'
import { apply, Config } from '../src/index.ts'

const record = { id: 'a1', name: 'Writer', workspaceId: 'w1', createdAt: '2026-12-15T00:00:00.000Z' }

describe('ui-assistants host', () => {
  it('starts with an empty roster and fills each record\'s optional fields', () => {
    expect(Config({}).roster?.get()).toEqual([])
    expect(Config({ roster: [record] }).roster?.get()).toEqual([{ ...record, avatar: '', color: 'blue', role: '' }])
    expect(Config({ roster: [{ ...record, sessionId: 's1', color: 'green' }] }).roster?.get()?.[0]).toMatchObject({ sessionId: 's1', color: 'green' })
  })

  it('rejects a record without its identity, name, Workspace, or creation time, and an unknown color', () => {
    for (const field of ['id', 'name', 'workspaceId', 'createdAt'] as const) {
      const { [field]: _dropped, ...rest } = record
      expect(() => Config({ roster: [rest] })).toThrow()
    }
    expect(() => Config({ roster: [{ ...record, color: 'purple' }] } as never)).toThrow()
  })

  it('loads as an inert Loader entry that only declares its synced Config', async () => {
    const ctx = new Context()
    onTestFinished(() => ctx.fiber.dispose())
    let received: Config | undefined
    const fiber = ctx.plugin({
      Config,
      apply: (_ctx: Context, config: Config) => { received = config; apply() },
    }, { roster: [record] })
    await expect(fiber.await()).resolves.toBeDefined()
    expect(received?.roster.get()?.[0]?.name).toBe('Writer')
  })
})
