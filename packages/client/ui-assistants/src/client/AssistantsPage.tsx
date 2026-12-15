/**
 * The Assistants page: every saved assistant in a list on the left, each with its avatar, name, and either its
 * current status or the first line of its role, and the selected assistant's own conversation on the right.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Button, IconEditOutlineRegular, IconPlusOutlineRegular, IconTrashOutlineRegular, Modal, StateDot,
} from '@nexcorecode/harness-client-ui-primitives'
import type {
  HostObservable, InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime,
} from '@nexcorecode/harness-client-ui-slots'
import type { SessionReference } from '@nexcorecode/harness-api-session-controller/client'
import type { WorkspaceSelectedHandler } from '@nexcorecode/harness-client-ui-conversation/client'
import type {} from '@nexcorecode/harness-client-ui-session-status/client'
import type {} from '@nexcorecode/harness-client-ui-workspace/client'
import type { SessionId } from '@nexcorecode/harness-session/types'
import type { AssistantRecord } from '../types.ts'
import type { AssistantActions } from './actions.ts'
import { AssistantAvatar } from './AssistantAvatar.tsx'
import { AssistantEditor, type WorkspaceChoice } from './AssistantEditor.tsx'
import type { NS } from './locales.ts'
import {
  ASSISTANT_TEMPLATES, assistantState, avatarMark, readRoster, rolePreview, STATE_DOT, type AssistantDraft,
} from './roster.ts'
import type {} from './slots.ts'
import css from './AssistantsPage.module.css'

/** What the page's registration injects. */
export interface AssistantsInjected {
  /** The synced roster field, possibly absent or malformed. */
  readonly hooks: { readonly roster: HostObservable<unknown> }
  /** Roster and Session actions. */
  readonly actions: AssistantActions
  /** Retain an assistant's Session while the page shows it; the page releases the reference. */
  readonly retain: (sessionId: SessionId) => SessionReference
  /** Show an assistant's Session in Code. */
  readonly openInCode: (sessionId: SessionId) => void
}

/** Full props of the page. */
export type AssistantsPageProps = PropsRuntime<'main'>
  & InjectFace<AssistantsInjected>
  & Pick<PropsRenderSlots<'assistants.conversation'>, 'renderSlot' | 'SessionProvider'>
  & PropsLocale<typeof NS>

type EditorState =
  | { readonly mode: 'create'; readonly initial: AssistantDraft }
  | { readonly mode: 'edit'; readonly id: string; readonly initial: AssistantDraft }

/** The conversation keeps its own Workspace: picking another one in the hero changes nothing. */
const keepWorkspace: WorkspaceSelectedHandler = () => Promise.resolve()

/**
 * Hold a reference to `sessionId` while it is shown.
 * @param sessionId - the Session to hold, or undefined for none.
 * @param retain - the injected retain operation.
 * @returns the reference once it is held for that Session.
 */
function useRetained(sessionId: SessionId | undefined, retain: AssistantsInjected['retain']): SessionReference | undefined {
  const [held, setHeld] = useState<SessionReference | undefined>(undefined)
  useEffect(() => {
    if (sessionId === undefined) return undefined
    const reference = retain(sessionId)
    setHeld(reference)
    return () => {
      reference.release()
      setHeld(undefined)
    }
  }, [sessionId, retain])
  return held !== undefined && held.sessionId === sessionId ? held : undefined
}

/**
 * Render the page.
 * @param props - the roster, Workspaces, Session status, actions, and the embedded conversation.
 * @returns the page.
 */
export function AssistantsPage(props: AssistantsPageProps): ReactNode {
  const { useRoster, useWorkspaces, useSessionStatus, actions, retain, openInCode, renderSlot, SessionProvider, t } = props
  const value = useRoster(snapshot => snapshot)
  const roster = useMemo(() => readRoster(value), [value])
  const items = useWorkspaces(snapshot => snapshot.items)
  const workspaces = useMemo<WorkspaceChoice[]>(() => [...items]
    .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))
    .map(item => ({ id: item.workspaceId, title: item.title })), [items])
  const statuses = useSessionStatus(snapshot => snapshot)
  const [chosen, setChosen] = useState<string | undefined>(undefined)
  const [editor, setEditor] = useState<EditorState | undefined>(undefined)
  const [deleting, setDeleting] = useState<AssistantRecord | undefined>(undefined)
  const [deleteFailure, setDeleteFailure] = useState<string | undefined>(undefined)
  const [notice, setNotice] = useState<{ readonly id: string; readonly text: string } | undefined>(undefined)
  const [starting, setStarting] = useState<string | undefined>(undefined)
  const selected = roster.find(record => record.id === chosen) ?? roster[0]
  const sessionId = selected?.sessionId as SessionId | undefined
  const reference = useRetained(sessionId, retain)

  const start = useCallback(async (id: string): Promise<void> => {
    setStarting(id)
    setNotice(undefined)
    const outcome = await actions.start(id)
    setStarting(current => (current === id ? undefined : current))
    if (!outcome.ok) setNotice({ id, text: t('pane.startFailed', { message: outcome.message }) })
  }, [actions, t])

  const blankDraft = (): AssistantDraft => ({ name: '', avatar: '', color: 'blue', role: '', workspaceId: workspaces[0]?.id ?? '' })
  const openCreate = (draft: AssistantDraft = blankDraft()): void => { setEditor({ mode: 'create', initial: draft }) }

  const submit = async (open: EditorState, draft: AssistantDraft): Promise<string | undefined> => {
    if (open.mode === 'create') {
      const outcome = await actions.create(draft)
      if (!outcome.ok) return outcome.message
      setEditor(undefined)
      setChosen(outcome.id)
      void start(outcome.id)
      return undefined
    }
    const outcome = await actions.update(open.id, draft)
    if (!outcome.ok) return outcome.message
    setEditor(undefined)
    setNotice(outcome.message === undefined ? undefined : { id: open.id, text: t('pane.sendFailed', { message: outcome.message }) })
    return undefined
  }

  const confirmDelete = async (record: AssistantRecord): Promise<void> => {
    const outcome = await actions.remove(record.id)
    if (!outcome.ok) {
      setDeleteFailure(t('delete.failed', { message: outcome.message }))
      return
    }
    setDeleting(undefined)
    setDeleteFailure(undefined)
  }

  return (
    <div className={css.page}>
      <nav className={css.list} aria-label={t('list.aria')}>
        <div className={css.listHeading}>
          <h1>{t('list.title')}</h1>
          <Button size="sm" variant="ghost" icon={<IconPlusOutlineRegular />} onClick={() => { openCreate() }}>
            {t('list.new')}
          </Button>
        </div>
        <ul className={css.rows}>
          {roster.map((record) => {
            const state = assistantState(record.sessionId === undefined ? undefined : statuses.get(record.sessionId as SessionId))
            const line = state === 'idle' ? rolePreview(record.role) ?? t('list.noRole') : t(`status.${state}`)
            return (
              <li key={record.id}>
                <button
                  type="button"
                  className={css.row}
                  aria-current={record.id === selected?.id}
                  onClick={() => { setChosen(record.id) }}
                >
                  <AssistantAvatar mark={avatarMark(record)} color={record.color} />
                  <span className={css.rowText}>
                    <span className={css.rowName}>{record.name}</span>
                    <span className={css.rowLine}>{line}</span>
                  </span>
                  {state !== 'idle' && <StateDot state={STATE_DOT[state]} />}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
      <section className={css.pane}>
        {selected === undefined
          ? (
            <div className={css.centered}>
              <h2>{t('empty.title')}</h2>
              <p>{t('empty.body')}</p>
              <div className={css.templates}>
                {ASSISTANT_TEMPLATES.map(template => (
                  <Button
                    key={template.id}
                    variant="outline"
                    aria-label={t('empty.useTemplate', { name: t(template.name) })}
                    onClick={() => {
                      openCreate({
                        ...blankDraft(), name: t(template.name), role: t(template.role), avatar: template.avatar, color: template.color,
                      })
                    }}
                  >
                    {`${template.avatar} ${t(template.name)}`}
                  </Button>
                ))}
              </div>
              <Button variant="primary" icon={<IconPlusOutlineRegular />} onClick={() => { openCreate() }}>{t('empty.blank')}</Button>
            </div>
          )
          : (
            <>
              <header className={css.paneHeading}>
                <AssistantAvatar mark={avatarMark(selected)} color={selected.color} />
                <div className={css.paneTitle}>
                  <h2>{selected.name}</h2>
                  <span className={css.rowLine}>{rolePreview(selected.role) ?? t('list.noRole')}</span>
                </div>
                <div className={css.paneActions}>
                  {sessionId !== undefined && (
                    <Button size="sm" variant="ghost" onClick={() => { openInCode(sessionId) }}>{t('pane.openCode')}</Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<IconEditOutlineRegular />}
                    onClick={() => {
                      setEditor({
                        mode: 'edit',
                        id: selected.id,
                        initial: {
                          name: selected.name, avatar: selected.avatar, color: selected.color, role: selected.role,
                          workspaceId: selected.workspaceId,
                        },
                      })
                    }}
                  >
                    {t('pane.edit')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<IconTrashOutlineRegular />}
                    onClick={() => { setDeleteFailure(undefined); setDeleting(selected) }}
                  >
                    {t('pane.delete')}
                  </Button>
                </div>
              </header>
              {notice !== undefined && notice.id === selected.id && <p className={css.notice} role="alert">{notice.text}</p>}
              {sessionId === undefined
                ? (
                  <div className={css.centered}>
                    <p>{t('pane.noSession')}</p>
                    <Button variant="primary" disabled={starting === selected.id} onClick={() => { void start(selected.id) }}>
                      {starting === selected.id ? t('pane.starting') : t('pane.start')}
                    </Button>
                  </div>
                )
                : reference === undefined
                  ? <div className={css.centered} />
                  : (
                    <SessionProvider session={reference}>
                      {renderSlot('assistants.conversation', {
                        headline: t('pane.headline', { name: selected.name }),
                        onWorkspaceSelected: keepWorkspace,
                      })}
                    </SessionProvider>
                  )}
            </>
          )}
      </section>
      {editor !== undefined && (
        <AssistantEditor
          key={editor.mode === 'edit' ? editor.id : 'create'}
          mode={editor.mode}
          initial={editor.initial}
          workspaces={workspaces}
          onSubmit={async draft => submit(editor, draft)}
          onClose={() => { setEditor(undefined) }}
          t={t}
        />
      )}
      {deleting !== undefined && (
        <Modal
          open
          onClose={() => { setDeleting(undefined) }}
          title={t('delete.title', { name: deleting.name })}
          description={t('delete.body')}
          closeLabel={t('delete.cancel')}
          footer={(
            <>
              <Button variant="ghost" onClick={() => { setDeleting(undefined) }}>{t('delete.cancel')}</Button>
              <Button variant="primary" onClick={() => { void confirmDelete(deleting) }}>{t('delete.confirm')}</Button>
            </>
          )}
        >
          {deleteFailure !== undefined && <p className={css.error} role="alert">{deleteFailure}</p>}
        </Modal>
      )}
    </div>
  )
}
