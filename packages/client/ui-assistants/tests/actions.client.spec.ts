import { describe, expect, it, vi } from 'vitest'
import type { SessionId } from '@nexcorecode/harness-session/types'
import type { AssistantRecord } from '../src/types.ts'
import { createAssistantActions, type AssistantHost, type RosterWrite } from '../src/client/actions.ts'
import type { AssistantDraft } from '../src/client/roster.ts'

const draft: AssistantDraft = { name: ' Writer ', avatar: '✍️', color: 'green', role: ' Write posts ', workspaceId: 'w1' }

/** A Host over an in-memory roster whose revision moves with every write. */
function fakeHost(initial: AssistantRecord[] = []) {
  const state = { roster: initial, revision: 1 }
  let ids = 0
  const host = {
    read: vi.fn(async () => ({ roster: state.roster, revision: state.revision })),
    write: vi.fn(async (roster: readonly AssistantRecord[], revision: number): Promise<RosterWrite> => {
      if (revision !== state.revision) return { ok: false, stale: true, message: 'stale' }
      state.roster = [...roster]
      state.revision += 1
      return { ok: true }
    }),
    createSession: vi.fn(async (_workspaceId: string) => 'session-1' as SessionId),
    brief: vi.fn(async (_sessionId: SessionId, _title: string | undefined, _message: string) => {}),
    newId: () => `id-${++ids}`,
    now: () => '2026-12-15T00:00:00.000Z',
    introMessage: (record: AssistantRecord) => `intro ${record.name}: ${record.role}`,
    updateMessage: (record: AssistantRecord) => `update ${record.role}`,
  } satisfies AssistantHost
  return { host, state }
}

describe('createAssistantActions', () => {
  it('creates a trimmed record without a Session, then starts it in its Workspace and briefs it', async () => {
    const { host, state } = fakeHost()
    const actions = createAssistantActions(host)
    await expect(actions.create(draft)).resolves.toEqual({ ok: true, id: 'id-1' })
    expect(state.roster).toEqual([{ id: 'id-1', name: 'Writer', avatar: '✍️', color: 'green', role: 'Write posts', workspaceId: 'w1', createdAt: '2026-12-15T00:00:00.000Z' }])
    await expect(actions.start('id-1')).resolves.toEqual({ ok: true, id: 'id-1' })
    expect(host.createSession).toHaveBeenCalledWith('w1')
    expect(state.roster[0]?.sessionId).toBe('session-1')
    expect(host.brief).toHaveBeenCalledWith('session-1', 'Writer', 'intro Writer: Write posts')
  })

  it('starts an assistant without a role by naming its Session only', async () => {
    const { host } = fakeHost([{ id: 'a', name: 'Blank', avatar: '', color: 'blue', role: '', workspaceId: 'w', createdAt: 't' }])
    await createAssistantActions(host).start('a')
    expect(host.brief).toHaveBeenCalledWith('session-1', 'Blank', '')
  })

  it('reports why a start failed at each step', async () => {
    const record: AssistantRecord = { id: 'a', name: 'A', avatar: '', color: 'blue', role: 'r', workspaceId: 'w', createdAt: 't' }
    const missing = fakeHost()
    await expect(createAssistantActions(missing.host).start('a')).resolves.toEqual({ ok: false, message: 'assistant a no longer exists' })

    const refused = fakeHost([record])
    refused.host.createSession.mockRejectedValueOnce(new Error('no workspace'))
    await expect(createAssistantActions(refused.host).start('a')).resolves.toEqual({ ok: false, message: 'no workspace' })

    const unread = fakeHost([record])
    unread.host.read.mockRejectedValueOnce('offline')
    await expect(createAssistantActions(unread.host).start('a')).resolves.toEqual({ ok: false, message: 'offline' })

    const unlinked = fakeHost([record])
    unlinked.host.write.mockResolvedValueOnce({ ok: false, stale: false, message: 'read only' })
    await expect(createAssistantActions(unlinked.host).start('a')).resolves.toEqual({ ok: false, message: 'read only' })

    const removed = fakeHost([record])
    removed.host.createSession.mockImplementationOnce(async () => { removed.state.roster = []; return 'session-1' as SessionId })
    await expect(createAssistantActions(removed.host).start('a')).resolves.toEqual({ ok: false, message: 'assistant a no longer exists' })

    const silent = fakeHost([record])
    silent.host.brief.mockRejectedValueOnce(new Error('rename refused'))
    await expect(createAssistantActions(silent.host).start('a')).resolves.toEqual({ ok: false, message: 'rename refused' })
    expect(silent.state.roster[0]?.sessionId).toBe('session-1')
  })

  it('renames and re-briefs a running assistant only for what changed', async () => {
    const record: AssistantRecord = { id: 'a', name: 'A', avatar: '', color: 'blue', role: 'old', workspaceId: 'w', sessionId: 's', createdAt: 't' }
    const { host, state } = fakeHost([record])
    const actions = createAssistantActions(host)
    const same: AssistantDraft = { name: 'A', avatar: '', color: 'red', role: 'old', workspaceId: 'w' }
    await expect(actions.update('a', same)).resolves.toEqual({ ok: true, id: 'a' })
    expect(state.roster[0]?.color).toBe('red')
    expect(host.brief).not.toHaveBeenCalled()

    await actions.update('a', { ...same, name: 'B' })
    expect(host.brief).toHaveBeenLastCalledWith('s', 'B', '')
    await actions.update('a', { ...same, name: 'B', role: 'new' })
    expect(host.brief).toHaveBeenLastCalledWith('s', undefined, 'update new')
    await actions.update('a', { ...same, name: 'C', role: 'newer' })
    expect(host.brief).toHaveBeenLastCalledWith('s', 'C', 'update newer')
    host.brief.mockClear()
    await actions.update('a', { ...same, name: 'C', role: '' })
    expect(host.brief).not.toHaveBeenCalled()
    expect(state.roster[0]).toMatchObject({ name: 'C', role: '', sessionId: 's' })
  })

  it('saves an edit before a Session exists without briefing anything', async () => {
    const { host, state } = fakeHost([{ id: 'a', name: 'A', avatar: '', color: 'blue', role: 'r', workspaceId: 'w', createdAt: 't' }])
    await expect(createAssistantActions(host).update('a', { ...draft, name: 'Z' })).resolves.toEqual({ ok: true, id: 'a' })
    expect(state.roster[0]?.name).toBe('Z')
    expect(host.brief).not.toHaveBeenCalled()
  })

  it('keeps a saved edit and reports a briefing that failed', async () => {
    const { host } = fakeHost([{ id: 'a', name: 'A', avatar: '', color: 'blue', role: 'r', workspaceId: 'w', sessionId: 's', createdAt: 't' }])
    host.brief.mockRejectedValueOnce(new Error('offline'))
    await expect(createAssistantActions(host).update('a', { ...draft, role: 'x' })).resolves.toEqual({ ok: true, id: 'a', message: 'offline' })
  })

  it('reports an edit to an assistant that is gone, and a save that failed', async () => {
    const { host } = fakeHost()
    await expect(createAssistantActions(host).update('a', draft)).resolves.toEqual({ ok: false, message: 'assistant a no longer exists' })
    host.write.mockRejectedValueOnce(new Error('disk full'))
    await expect(createAssistantActions(host).create(draft)).resolves.toEqual({ ok: false, message: 'disk full' })
    const saved = fakeHost([{ id: 'a', name: 'A', avatar: '', color: 'blue', role: '', workspaceId: 'w', createdAt: 't' }])
    saved.host.write.mockResolvedValueOnce({ ok: false, stale: false, message: 'read only' })
    await expect(createAssistantActions(saved.host).update('a', draft)).resolves.toEqual({ ok: false, message: 'read only' })
  })

  it('removes an assistant and reports a refused removal', async () => {
    const { host, state } = fakeHost([{ id: 'a', name: 'A', avatar: '', color: 'blue', role: '', workspaceId: 'w', createdAt: 't' }])
    const actions = createAssistantActions(host)
    await expect(actions.remove('a')).resolves.toEqual({ ok: true, id: 'a' })
    expect(state.roster).toEqual([])
    host.write.mockResolvedValueOnce({ ok: false, stale: false, message: 'read only' })
    await expect(actions.remove('a')).resolves.toEqual({ ok: false, message: 'read only' })
  })

  it('reads again after a stale write and gives up after three tries', async () => {
    const { host, state } = fakeHost()
    host.write.mockImplementationOnce(async () => { state.revision += 1; return { ok: false, stale: true, message: 'stale' } })
    await expect(createAssistantActions(host).create(draft)).resolves.toEqual({ ok: true, id: 'id-1' })
    expect(host.read).toHaveBeenCalledTimes(2)

    const always = fakeHost()
    always.host.write.mockResolvedValue({ ok: false, stale: true, message: 'still stale' })
    await expect(createAssistantActions(always.host).create(draft)).resolves.toEqual({ ok: false, message: 'still stale' })
    expect(always.host.write).toHaveBeenCalledTimes(3)
  })

  it('runs writes one at a time so two quick creates both land', async () => {
    const { host, state } = fakeHost()
    const actions = createAssistantActions(host)
    const results = await Promise.all([actions.create(draft), actions.create({ ...draft, name: 'Second' })])
    expect(results.every(result => result.ok)).toBe(true)
    expect(state.roster.map(record => record.name)).toEqual(['Writer', 'Second'])
  })
})
