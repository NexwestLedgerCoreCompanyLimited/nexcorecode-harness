/**
 * What the Assistants page asks of the Host: saving the roster through the settings Remote, and creating and briefing
 * each assistant's Session. Roster writes run one at a time and read the saved roster first, so two edits in a row, or
 * an edit from another window, are never lost; a write refused as stale reads again and retries.
 */
import type { SessionId } from '@nexcorecode/harness-session/types'
import type { AssistantRecord } from '../types.ts'
import { normalizeDraft, patchRecord, withoutRecord, withRecord, type AssistantDraft } from './roster.ts'

/** The saved roster and the settings revision it was read at. */
export interface RosterRead {
  /** Saved records. */
  readonly roster: readonly AssistantRecord[]
  /** Revision to send back with the next write. */
  readonly revision: number
}

/** The result of one roster write. */
export type RosterWrite = { readonly ok: true } | { readonly ok: false; readonly stale: boolean; readonly message: string }

/** The Host operations the actions are built on. */
export interface AssistantHost {
  /** Read the saved roster; rejects with a message when the settings cannot be read. */
  readonly read: () => Promise<RosterRead>
  /** Save the roster if it is still at `revision`. */
  readonly write: (roster: readonly AssistantRecord[], revision: number) => Promise<RosterWrite>
  /** Create an empty Session in a Workspace; rejects when the Host refuses. */
  readonly createSession: (workspaceId: string) => Promise<SessionId>
  /** Retitle a Session when `title` is given, then send it `message` unless it is empty; rejects with the failure. */
  readonly brief: (sessionId: SessionId, title: string | undefined, message: string) => Promise<void>
  /** A new record id. */
  readonly newId: () => string
  /** The current instant in ISO-8601. */
  readonly now: () => string
  /** The message that briefs a new Session. */
  readonly introMessage: (record: AssistantRecord) => string
  /** The message that tells a running assistant its role changed. */
  readonly updateMessage: (record: AssistantRecord) => string
}

/** How an action ended: `message` explains a failure, or a later step that failed after the save. */
export type AssistantOutcome =
  | { readonly ok: true; readonly id: string; readonly message?: string }
  | { readonly ok: false; readonly message: string }

/** The actions the page calls. */
export interface AssistantActions {
  /** Save a new assistant without a Session; the page starts it next. */
  readonly create: (draft: AssistantDraft) => Promise<AssistantOutcome>
  /** Save changed fields, then retitle and re-brief the Session when the name or role changed. */
  readonly update: (id: string, draft: AssistantDraft) => Promise<AssistantOutcome>
  /** Remove an assistant from the roster; its Session stays. */
  readonly remove: (id: string) => Promise<AssistantOutcome>
  /** Give an assistant a new Session in its Workspace and brief it with its role. */
  readonly start: (id: string) => Promise<AssistantOutcome>
}

/** Stale writes retried before the change is reported as failed. */
const WRITE_ATTEMPTS = 3

/** The next roster to save, or undefined to only read, and the record the change names. */
interface RosterChange {
  readonly next: AssistantRecord[] | undefined
  readonly record: AssistantRecord | undefined
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Build the page's actions over the Host operations.
 * @param host - the settings, Session, and copy operations.
 * @returns the actions.
 */
export function createAssistantActions(host: AssistantHost): AssistantActions {
  let queue: Promise<unknown> = Promise.resolve()
  // `run` never rejects: every failure becomes a result, so one failed write never blocks the next.
  /**
   * Apply `change` to the latest saved roster, one write at a time, and report the record it names. A change that
   * returns no next roster only reads.
   */
  const mutate = (change: (roster: readonly AssistantRecord[]) => RosterChange) => {
    const run = async (): Promise<{ ok: true; record: AssistantRecord | undefined } | { ok: false; message: string }> => {
      let failure = ''
      for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt += 1) {
        let read: RosterRead
        try {
          read = await host.read()
        } catch (error: unknown) {
          return { ok: false, message: messageOf(error) }
        }
        const { next, record } = change(read.roster)
        if (next === undefined) return { ok: true, record }
        let written: RosterWrite
        try {
          written = await host.write(next, read.revision)
        } catch (error: unknown) {
          return { ok: false, message: messageOf(error) }
        }
        if (written.ok) return { ok: true, record }
        failure = written.message
        if (!written.stale) break
      }
      return { ok: false, message: failure }
    }
    const result = queue.then(run)
    queue = result
    return result
  }
  const find = (id: string) => (roster: readonly AssistantRecord[]) => ({
    next: undefined, record: roster.find(item => item.id === id),
  })
  return {
    create: async (draft) => {
      const record: AssistantRecord = { id: host.newId(), ...normalizeDraft(draft), createdAt: host.now() }
      const saved = await mutate(roster => ({ next: withRecord(roster, record), record }))
      return saved.ok ? { ok: true, id: record.id } : saved
    },
    update: async (id, draft) => {
      const fields = normalizeDraft(draft)
      let before: AssistantRecord | undefined
      const saved = await mutate((roster) => {
        before = roster.find(item => item.id === id)
        const next = patchRecord(roster, id, fields)
        return { next, record: next.find(item => item.id === id) }
      })
      if (!saved.ok) return saved
      const record = saved.record
      if (record === undefined || before === undefined) return { ok: false, message: `assistant ${id} no longer exists` }
      const sessionId = record.sessionId as SessionId | undefined
      const renamed = before.name !== record.name
      const rebriefed = before.role !== record.role && record.role !== ''
      if (sessionId === undefined || (!renamed && !rebriefed)) return { ok: true, id }
      try {
        if (rebriefed) await host.brief(sessionId, renamed ? record.name : undefined, host.updateMessage(record))
        else await host.brief(sessionId, record.name, '')
      } catch (error: unknown) {
        return { ok: true, id, message: messageOf(error) }
      }
      return { ok: true, id }
    },
    remove: async (id) => {
      const saved = await mutate(roster => ({ next: withoutRecord(roster, id), record: undefined }))
      return saved.ok ? { ok: true, id } : saved
    },
    start: async (id) => {
      const found = await mutate(find(id))
      if (!found.ok) return found
      const record = found.record
      if (record === undefined) return { ok: false, message: `assistant ${id} no longer exists` }
      let sessionId: SessionId
      try {
        sessionId = await host.createSession(record.workspaceId)
      } catch (error: unknown) {
        return { ok: false, message: messageOf(error) }
      }
      const linked = await mutate((roster) => {
        const next = patchRecord(roster, id, { sessionId })
        return { next, record: next.find(item => item.id === id) }
      })
      if (!linked.ok) return linked
      const current = linked.record
      if (current === undefined) return { ok: false, message: `assistant ${id} no longer exists` }
      try {
        await host.brief(sessionId, current.name, current.role === '' ? '' : host.introMessage(current))
      } catch (error: unknown) {
        return { ok: false, message: messageOf(error) }
      }
      return { ok: true, id }
    },
  }
}
