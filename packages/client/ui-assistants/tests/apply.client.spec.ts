/** The browser half: what it registers, the access gate, and the Host operations behind the page's actions. */
import { Context, Service } from '@nexcorecode/cordis'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SlotRegistry } from '@nexcorecode/harness-client-ui-renderer/client'
import { resolveSlotLabel, type StoredEntry } from '@nexcorecode/harness-client-ui-slots'
import { makeTranslate, RemoteError, StaticRemoteAccess, syncedConfig } from '@nexcorecode/harness-client-test-runtime'
import type { SessionId } from '@nexcorecode/harness-session/types'
import type {} from '@nexcorecode/harness-client-ui-sidebar/client'
import type {} from '../src/client/slots.ts'
import type { AssistantRecord, AssistantsConfig } from '../src/types.ts'
import {
  apply, ASSISTANTS_PANEL, CODE_PANEL, createAssistantHost, inject, SETTINGS_NS,
} from '../src/client/index.ts'
import { AssistantConversation } from '../src/client/AssistantConversation.tsx'
import { AssistantsPage, type AssistantsInjected } from '../src/client/AssistantsPage.tsx'
import { en, zh } from '../src/client/locales.ts'
import { AssistantsPanelIcon, CodePanelIcon } from '../src/client/PanelIcons.tsx'

const Empty = () => null

const record: AssistantRecord = {
  id: 'a1', name: 'Writer', avatar: '', color: 'blue', role: 'Write posts', workspaceId: 'w1', createdAt: '2026-12-15T00:00:00.000Z',
}

// A Service keeps the namespace lookup that the real Gateway gives `remote.settings`.
class RemoteStub extends Service {
  constructor(ctx: Context) {
    super(ctx, 'remote')
  }
}

interface Stubs {
  readonly settings: { describe: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> }
  readonly session: { rename: ReturnType<typeof vi.fn>; prompt: ReturnType<typeof vi.fn> }
  readonly sessions: { create: ReturnType<typeof vi.fn>; using: ReturnType<typeof vi.fn>; retain: ReturnType<typeof vi.fn> }
  readonly openSession: ReturnType<typeof vi.fn>
  readonly registerLocale: ReturnType<typeof vi.fn>
}

function stubs(): Stubs {
  const session = {
    rename: vi.fn(async () => ({ ok: true, value: undefined })),
    prompt: vi.fn(async () => ({ ok: true, value: { accepted: true } })),
  }
  return {
    settings: { describe: vi.fn(), update: vi.fn() },
    session,
    sessions: {
      create: vi.fn(async () => 's1' as SessionId),
      using: vi.fn(async (_id: SessionId, _options: object, use: (reference: object) => Promise<void>) => {
        await use({ ready: Promise.resolve({ session }) })
      }),
      retain: vi.fn((sessionId: SessionId) => ({ sessionId, release: vi.fn() })),
    },
    openSession: vi.fn(),
    registerLocale: vi.fn(() => () => {}),
  }
}

async function context(s: Stubs, allows: (action: string) => boolean = () => true): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  new StaticRemoteAccess(ctx, allows)
  new RemoteStub(ctx)
  await ctx.plugin({ apply(provider: Context) { provider.provide('remote.settings', s.settings as never) } }).await()
  ctx.provide('locale', { register: s.registerLocale, bind: () => makeTranslate(en) } as never)
  ctx.provide('sessions', s.sessions as never)
  ctx.provide('uiWorkspace', { openSession: s.openSession } as never)
  ctx.slots.register({
    name: 'root',
    children: { main: { kind: 'keyed', scope: 'root' }, 'sidebar.panellist': { kind: 'list', scope: 'root' } },
  } as never, Empty)
  return ctx
}

const contexts: Context[] = []
afterEach(async () => {
  for (const ctx of contexts.splice(0)) await ctx.fiber.dispose()
})

async function mounted(s: Stubs, allows?: (action: string) => boolean) {
  const ctx = await context(s, allows)
  contexts.push(ctx)
  const config = syncedConfig<AssistantsConfig>({ roster: [{ ...record }] })
  await ctx.plugin({ inject: [...inject], apply }, config).await()
  return { ctx, config }
}

function face(entry: StoredEntry): AssistantsInjected {
  const injected: object | undefined = entry.inject?.(undefined as never)
  return injected as AssistantsInjected
}

describe('ui-assistants browser half', () => {
  it('declares only the services it uses', () => {
    expect(inject).toEqual(['slots', 'locale', 'remote', 'remoteAccess', 'sessions', 'uiWorkspace'])
  })

  it('registers the page, its conversation, and the Code and Assistants rows above the others', async () => {
    const s = stubs()
    const { ctx, config } = await mounted(s)
    expect(s.registerLocale.mock.calls[0]?.[0]).toBe('assistants')
    expect(s.registerLocale.mock.calls[0]?.[1]).toMatchObject({ en, zh })
    const [page] = ctx.slots.entries('main')
    expect(page?.options.key).toBe(ASSISTANTS_PANEL)
    expect(page?.component).toBe(AssistantsPage)
    const injected = face(page!)
    expect(injected.hooks.roster).toBe(config.roster)
    expect(injected.retain('s1' as SessionId).sessionId).toBe('s1')
    expect(s.sessions.retain).toHaveBeenCalledWith('s1', { source: 'assistants' })
    injected.openInCode('s1' as SessionId)
    expect(s.openSession).toHaveBeenCalledWith('s1')
    expect(ctx.slots.entries('assistants.conversation').map(entry => entry.component)).toEqual([AssistantConversation])
    const rows = ctx.slots.entries('sidebar.panellist')
    expect(rows.map(entry => [entry.options.id, entry.options.order, entry.component])).toEqual([
      [CODE_PANEL, -20, CodePanelIcon], [ASSISTANTS_PANEL, -10, AssistantsPanelIcon],
    ])
    expect(rows.map(entry => resolveSlotLabel(entry.options.label))).toEqual([en['panel.code'], en['panel.assistants']])
  })

  it('contributes nothing while the current Peer may not write settings', async () => {
    const s = stubs()
    const allows = vi.fn(() => false)
    const { ctx } = await mounted(s, allows)
    expect(allows).toHaveBeenCalledWith('settings/update')
    expect(ctx.slots.entries('main')).toEqual([])
    expect(ctx.slots.entries('sidebar.panellist')).toEqual([])
  })
})

describe('createAssistantHost', () => {
  async function host(s: Stubs) {
    const ctx = await context(s)
    contexts.push(ctx)
    return createAssistantHost(ctx)
  }

  it('reads the saved roster and its revision from the plugin\'s settings entry', async () => {
    const s = stubs()
    const h = await host(s)
    s.settings.describe.mockResolvedValueOnce({ ok: true, value: { namespaces: [
      { ns: 'other', value: {}, revision: 9 }, { ns: SETTINGS_NS, value: { roster: [record, { id: 7 }] }, revision: 3 },
    ] } })
    await expect(h.read()).resolves.toEqual({ roster: [record], revision: 3 })
    for (const value of [null, [], 'text']) {
      s.settings.describe.mockResolvedValueOnce({ ok: true, value: { namespaces: [{ ns: SETTINGS_NS, value, revision: 1 }] } })
      await expect(h.read()).resolves.toEqual({ roster: [], revision: 1 })
    }
  })

  it('fails a read when settings are unavailable or the entry is missing', async () => {
    const s = stubs()
    const h = await host(s)
    s.settings.describe.mockResolvedValueOnce({ ok: false, error: new RemoteError('gateway/internal', 'Down', {}) })
    await expect(h.read()).rejects.toThrow('Down')
    s.settings.describe.mockResolvedValueOnce({ ok: true, value: { namespaces: [] } })
    await expect(h.read()).rejects.toThrow(en['error.unavailable'])
  })

  it('writes the roster at a revision and tells a stale write from a refused one', async () => {
    const s = stubs()
    const h = await host(s)
    s.settings.update.mockResolvedValueOnce({ ok: true, value: {} })
    await expect(h.write([record], 3)).resolves.toEqual({ ok: true })
    expect(s.settings.update).toHaveBeenCalledWith(SETTINGS_NS, { roster: [record] }, 3)
    s.settings.update.mockResolvedValueOnce({ ok: false, error: new RemoteError('settings/conflict', 'Stale', { ns: SETTINGS_NS, expected: 3, actual: 4 }) })
    await expect(h.write([], 3)).resolves.toEqual({ ok: false, stale: true, message: 'Stale' })
    s.settings.update.mockResolvedValueOnce({ ok: false, error: new RemoteError('settings/rejected', 'Bad', { ns: SETTINGS_NS }) })
    await expect(h.write([], 3)).resolves.toEqual({ ok: false, stale: false, message: 'Bad' })
  })

  it('creates a Session in the Workspace and briefs it under the assistant\'s name', async () => {
    const s = stubs()
    const h = await host(s)
    await expect(h.createSession('w1')).resolves.toBe('s1')
    expect(s.sessions.create).toHaveBeenCalledWith({ workspaceId: 'w1' })
    await h.brief('s1' as SessionId, 'Writer', 'Hello')
    expect(s.sessions.using).toHaveBeenCalledWith('s1', { source: 'assistants' }, expect.any(Function))
    expect(s.session.rename).toHaveBeenCalledWith('Writer')
    expect(s.session.prompt).toHaveBeenCalledWith([{ type: 'text', text: 'Hello' }], 'queue')
    // Without a title nothing is renamed; without a message nothing is sent.
    s.session.rename.mockClear()
    s.session.prompt.mockClear()
    await h.brief('s1' as SessionId, undefined, '')
    expect(s.session.rename).not.toHaveBeenCalled()
    expect(s.session.prompt).not.toHaveBeenCalled()
  })

  it('fails a brief whose rename or message is refused', async () => {
    const s = stubs()
    const h = await host(s)
    s.session.rename.mockResolvedValueOnce({ ok: false, error: new RemoteError('gateway/internal', 'Busy', {}) })
    await expect(h.brief('s1' as SessionId, 'Writer', 'Hello')).rejects.toThrow('Busy')
    s.session.prompt.mockResolvedValueOnce({ ok: false, error: new RemoteError('gateway/internal', 'Closed', {}) })
    await expect(h.brief('s1' as SessionId, undefined, 'Hello')).rejects.toThrow('Closed')
  })

  it('makes ids, times, and the briefing messages', async () => {
    const h = await host(stubs())
    expect(h.newId()).toMatch(/^[0-9a-f-]{36}$/)
    expect(Number.isNaN(Date.parse(h.now()))).toBe(false)
    expect(h.introMessage(record)).toBe(en['message.intro'].replace('{name}', 'Writer').replace('{role}', 'Write posts'))
    expect(h.updateMessage(record)).toBe(en['message.update'].replace('{role}', 'Write posts'))
  })
})
