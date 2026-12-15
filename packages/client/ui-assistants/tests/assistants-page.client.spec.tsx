// @vitest-environment jsdom
/** The Assistants page: the roster list, the empty state, the selected assistant's pane, and its dialogs. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SessionReference } from '@nexcorecode/harness-api-session-controller/client'
import type { WorkspaceId, WorkspaceView } from '@nexcorecode/harness-api-workspace-controller/types'
import { brandString } from '@nexcorecode/harness-brand'
import type { SessionStatusSnapshot } from '@nexcorecode/harness-client-ui-session-status/client'
import { makeTranslate, workspaceSnapshot } from '@nexcorecode/harness-client-test-runtime'
import type { SessionAreaProps } from '@nexcorecode/harness-client-ui-slots'
import type { SessionId } from '@nexcorecode/harness-session/types'
import type { AssistantRecord } from '../src/types.ts'
import type { AssistantActions, AssistantOutcome } from '../src/client/actions.ts'
import { AssistantsPage, type AssistantsPageProps } from '../src/client/AssistantsPage.tsx'
import { en } from '../src/client/locales.ts'

afterEach(() => { cleanup() })

const writer: AssistantRecord = {
  id: 'a1', name: 'Writer', avatar: '✍️', color: 'green', role: 'Write posts\nIn a calm voice', workspaceId: 'w1', sessionId: 's1', createdAt: '2026-12-15T00:00:00.000Z',
}
const planner: AssistantRecord = {
  id: 'a2', name: 'Planner', avatar: '', color: 'blue', role: '', workspaceId: 'w2', createdAt: '2026-12-15T00:00:00.000Z',
}
/** A Workspace row last changed at `updatedAt`. */
function workspace(id: string, title: string, updatedAt: string): WorkspaceView {
  return { workspaceId: brandString<WorkspaceId>(id), path: `/${id}`, title, sessionIds: [], createdAt: updatedAt, updatedAt }
}
const workspaces = [
  workspace('w1', 'Older', '2026-12-01T00:00:00.000Z'),
  workspace('w2', 'Newer', '2026-12-10T00:00:00.000Z'),
]

function actionsStub(overrides: Partial<AssistantActions> = {}): AssistantActions {
  return {
    create: vi.fn<AssistantActions['create']>(async () => ({ ok: true, id: 'a3' })),
    update: vi.fn<AssistantActions['update']>(async id => ({ ok: true, id })),
    remove: vi.fn<AssistantActions['remove']>(async id => ({ ok: true, id })),
    start: vi.fn<AssistantActions['start']>(async id => ({ ok: true, id })),
    ...overrides,
  }
}

function mount(roster: unknown, options: {
  actions?: AssistantActions
  statuses?: SessionStatusSnapshot
  items?: readonly WorkspaceView[]
} = {}) {
  const actions = options.actions ?? actionsStub()
  const released: string[] = []
  const retain = vi.fn((sessionId: SessionId) => ({
    sessionId,
    release: () => { released.push(sessionId) },
  }) as Pick<SessionReference, 'sessionId' | 'release'> as SessionReference)
  const openInCode = vi.fn()
  const slots: [string, object][] = []
  type Used = 'useRoster' | 'useWorkspaces' | 'useSessionStatus' | 'actions' | 'retain' | 'openInCode' | 'renderSlot' | 'SessionProvider' | 't'
  const props: Pick<AssistantsPageProps, Used> = {
    useRoster: <T,>(select: (value: unknown) => T): T => select(roster),
    useWorkspaces: select => select({ ...workspaceSnapshot(), items: options.items ?? workspaces }),
    useSessionStatus: select => select(options.statuses ?? new Map()),
    actions,
    retain,
    openInCode,
    renderSlot: (key: string, owner: object) => {
      slots.push([key, owner])
      return <p>conversation</p>
    },
    SessionProvider: ({ session, children }: SessionAreaProps) => <div data-session={session?.sessionId}>{children}</div>,
    t: makeTranslate(en),
  }
  const full = props as AssistantsPageProps
  const view = render(<AssistantsPage {...full} />)
  return { view, actions, retain, released, openInCode, slots, rerender: () => { view.rerender(<AssistantsPage {...full} />) } }
}

describe('AssistantsPage', () => {
  it('offers templates and a blank start while there are no assistants', async () => {
    const { actions } = mount('not a roster')
    expect(screen.getByRole('heading', { name: en['empty.title'] })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: en['empty.useTemplate'].replace('{name}', en['template.ads.name']) }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText<HTMLInputElement>(en['editor.name']).value).toBe(en['template.ads.name'])
    expect(within(dialog).getByLabelText<HTMLTextAreaElement>(en['editor.role']).value).toBe(en['template.ads.role'])
    // The most recently used Workspace is the default.
    expect(within(dialog).getByLabelText<HTMLSelectElement>(en['editor.workspace']).value).toBe('w2')
    fireEvent.click(within(dialog).getByRole('button', { name: en['editor.create'] }))
    await waitFor(() => { expect(actions.start).toHaveBeenCalledWith('a3') })
    expect(actions.create).toHaveBeenCalledWith({
      name: en['template.ads.name'], avatar: '🎯', color: 'amber', role: en['template.ads.role'], workspaceId: 'w2',
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens a blank editor from the empty state and from the list, and closes it', async () => {
    mount([], { items: [] })
    fireEvent.click(screen.getByRole('button', { name: en['empty.blank'] }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText<HTMLInputElement>(en['editor.name']).value).toBe('')
    expect(within(dialog).getByText(en['editor.noWorkspace'])).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: en['editor.cancel'] }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: en['list.new'] }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('keeps the editor open with the failure when creating fails', async () => {
    const actions = actionsStub({ create: vi.fn<AssistantActions['create']>(async () => ({ ok: false, message: 'denied' })) })
    mount([], { actions })
    fireEvent.click(screen.getByRole('button', { name: en['empty.blank'] }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(en['editor.name']), { target: { value: 'Scout' } })
    fireEvent.click(within(dialog).getByRole('button', { name: en['editor.create'] }))
    expect((await within(dialog).findByRole('alert')).textContent).toBe(en['editor.failed'].replace('{message}', 'denied'))
    expect(actions.start).not.toHaveBeenCalled()
  })

  it('lists each assistant with its status or role, and shows the first one with its conversation', () => {
    const statuses: SessionStatusSnapshot = new Map([[brandString<SessionId>('s1'), { running: true, pendingInteraction: undefined, completionUnread: false, completionFailed: false }]])
    const { retain, slots } = mount([writer, planner], { statuses })
    const rows = within(screen.getByRole('navigation', { name: en['list.aria'] })).getAllByRole('button').slice(1)
    expect(rows.map(row => row.textContent)).toEqual([`✍️Writer${en['status.running']}`, `PPlanner${en['list.noRole']}`])
    expect(rows[0]?.getAttribute('aria-current')).toBe('true')
    expect(screen.getByRole('heading', { name: 'Writer' })).toBeTruthy()
    expect(retain).toHaveBeenCalledWith('s1')
    expect(slots.map(([key]) => key)).toEqual(['assistants.conversation'])
    expect(slots[0]?.[1]).toMatchObject({ headline: en['pane.headline'].replace('{name}', 'Writer') })
    expect(document.querySelector('[data-session="s1"]')).not.toBeNull()
  })

  it('keeps the assistant in its own Workspace when the conversation picks another one', async () => {
    const { slots } = mount([writer])
    const owner = slots[0]?.[1] as { onWorkspaceSelected: (id: string) => Promise<void> }
    await expect(owner.onWorkspaceSelected('w2')).resolves.toBeUndefined()
  })

  it('keeps showing a later start in progress when an earlier one finishes', async () => {
    const third: AssistantRecord = { ...planner, id: 'a3', name: 'Scout' }
    const finishes: ((outcome: AssistantOutcome) => void)[] = []
    const actions = actionsStub({ start: vi.fn<AssistantActions['start']>(async () => new Promise((resolve) => { finishes.push(resolve) })) })
    mount([planner, third], { actions })
    fireEvent.click(screen.getByRole('button', { name: en['pane.start'] }))
    fireEvent.click(screen.getByRole('button', { name: /Scout/ }))
    fireEvent.click(screen.getByRole('button', { name: en['pane.start'] }))
    await act(async () => { finishes[0]?.({ ok: true, id: 'a2' }) })
    expect(screen.getByRole('button', { name: en['pane.starting'] })).toBeTruthy()
    await act(async () => { finishes[1]?.({ ok: true, id: 'a3' }) })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('releases the shown conversation when another assistant is chosen, and starts one without a Session', async () => {
    let finish: (outcome: AssistantOutcome) => void = () => {}
    const actions = actionsStub({ start: vi.fn<AssistantActions['start']>(async () => new Promise((resolve) => { finish = resolve })) })
    const { released } = mount([writer, planner], { actions })
    fireEvent.click(screen.getByRole('button', { name: /Planner/ }))
    expect(released).toEqual(['s1'])
    expect(screen.getByText(en['pane.noSession'])).toBeTruthy()
    expect(screen.queryByRole('button', { name: en['pane.openCode'] })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: en['pane.start'] }))
    const starting = screen.getByRole('button', { name: en['pane.starting'] }) as HTMLButtonElement
    expect(starting.disabled).toBe(true)
    await act(async () => { finish({ ok: false, message: 'offline' }) })
    expect(screen.getByRole('alert').textContent).toBe(en['pane.startFailed'].replace('{message}', 'offline'))
    expect(screen.getByRole('button', { name: en['pane.start'] })).toBeTruthy()
    // The notice belongs to Planner and hides while another assistant shows.
    fireEvent.click(screen.getByRole('button', { name: /Writer/ }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('opens the conversation in Code', () => {
    const { openInCode } = mount([writer])
    fireEvent.click(screen.getByRole('button', { name: en['pane.openCode'] }))
    expect(openInCode).toHaveBeenCalledWith('s1')
  })

  it('edits the selected assistant and reports a role that could not be sent', async () => {
    const actions = actionsStub({ update: vi.fn<AssistantActions['update']>(async id => ({ ok: true, id, message: 'busy' })) })
    mount([writer], { actions })
    fireEvent.click(screen.getByRole('button', { name: en['pane.edit'] }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: en['editor.editTitle'] })).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText(en['editor.role']), { target: { value: 'Write threads' } })
    fireEvent.click(within(dialog).getByRole('button', { name: en['editor.save'] }))
    await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
    expect(actions.update).toHaveBeenCalledWith('a1', {
      name: 'Writer', avatar: '✍️', color: 'green', role: 'Write threads', workspaceId: 'w1',
    })
    expect(screen.getByRole('alert').textContent).toBe(en['pane.sendFailed'].replace('{message}', 'busy'))
  })

  it('keeps the editor open when saving an edit fails, and clears an old notice after a clean save', async () => {
    const update = vi.fn<AssistantActions['update']>()
      .mockResolvedValueOnce({ ok: false, message: 'conflict' })
      .mockResolvedValueOnce({ ok: true, id: 'a1' })
    mount([writer], { actions: actionsStub({ update }) })
    fireEvent.click(screen.getByRole('button', { name: en['pane.edit'] }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: en['editor.save'] }))
    expect((await within(dialog).findByRole('alert')).textContent).toBe(en['editor.failed'].replace('{message}', 'conflict'))
    fireEvent.click(within(dialog).getByRole('button', { name: en['editor.save'] }))
    await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('deletes the selected assistant after confirming, and shows a failed delete', async () => {
    const remove = vi.fn<AssistantActions['remove']>()
      .mockResolvedValueOnce({ ok: false, message: 'locked' })
      .mockResolvedValueOnce({ ok: true, id: 'a1' })
    mount([writer], { actions: actionsStub({ remove }) })
    fireEvent.click(screen.getByRole('button', { name: en['pane.delete'] }))
    let dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(en['delete.title'].replace('{name}', 'Writer'))).toBeTruthy()
    fireEvent.click(within(dialog).getAllByRole('button', { name: en['delete.cancel'] }).at(-1)!)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: en['pane.delete'] }))
    dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getAllByRole('button', { name: en['delete.cancel'] })[0]!)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: en['pane.delete'] }))
    dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: en['delete.confirm'] }))
    expect((await within(dialog).findByRole('alert')).textContent).toBe(en['delete.failed'].replace('{message}', 'locked'))
    fireEvent.click(within(dialog).getByRole('button', { name: en['delete.confirm'] }))
    await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
    expect(remove).toHaveBeenCalledWith('a1')
  })
})
