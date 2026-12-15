/** Pure helpers over the saved assistant roster: reading the synced value, editing it, and what a row shows. */
import type { SessionStatus } from '@nexcorecode/harness-client-ui-session-status/client'
import type { StateDotState } from '@nexcorecode/harness-client-ui-primitives'
import type { AssistantColor, AssistantRecord } from '../types.ts'
import type { AssistantsKey } from './locales.ts'

/** Avatar fills in the order the editor offers them. */
export const ASSISTANT_COLORS: readonly AssistantColor[] = ['blue', 'green', 'amber', 'red', 'gray']

/** The fields a person edits; the rest of a record is kept by the page. */
export interface AssistantDraft {
  /** Display name and Session title. */
  readonly name: string
  /** One emoji or short mark, or empty for the name's first letter. */
  readonly avatar: string
  /** Avatar fill. */
  readonly color: AssistantColor
  /** Standing instructions. */
  readonly role: string
  /** Workspace the assistant runs in. */
  readonly workspaceId: string
}

/** One starter assistant offered on the empty page. */
export interface AssistantTemplate {
  /** Template identity. */
  readonly id: 'marketer' | 'ads' | 'content'
  /** Key of the template's name. */
  readonly name: AssistantsKey
  /** Key of the template's role. */
  readonly role: AssistantsKey
  /** Avatar mark. */
  readonly avatar: string
  /** Avatar fill. */
  readonly color: AssistantColor
}

/** Starter assistants, in the order the empty page offers them. */
export const ASSISTANT_TEMPLATES: readonly AssistantTemplate[] = [
  { id: 'marketer', name: 'template.marketer.name', role: 'template.marketer.role', avatar: '📣', color: 'blue' },
  { id: 'ads', name: 'template.ads.name', role: 'template.ads.role', avatar: '🎯', color: 'amber' },
  { id: 'content', name: 'template.content.name', role: 'template.content.role', avatar: '✍️', color: 'green' },
]

function isColor(value: unknown): value is AssistantColor {
  return typeof value === 'string' && (ASSISTANT_COLORS as readonly string[]).includes(value)
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

/**
 * Read the synced roster value, keeping only well-formed records. A Host of another build can send a value this
 * browser does not expect, and the Host never sends a field it cannot project, so every part is checked here.
 * @param value - the synced Config field, possibly absent or malformed.
 * @returns the records in saved order, each id once.
 */
export function readRoster(value: unknown): AssistantRecord[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const records: AssistantRecord[] = []
  for (const item of value as readonly unknown[]) {
    if (typeof item !== 'object' || item === null) continue
    const entry = item as Record<string, unknown>
    const id = text(entry['id'])
    const name = text(entry['name'])
    const workspaceId = text(entry['workspaceId'])
    const createdAt = text(entry['createdAt'])
    if (id === undefined || id === '' || seen.has(id) || name === undefined || workspaceId === undefined || createdAt === undefined) continue
    seen.add(id)
    const sessionId = text(entry['sessionId'])
    records.push({
      id,
      name,
      avatar: text(entry['avatar']) ?? '',
      color: isColor(entry['color']) ? entry['color'] : 'blue',
      role: text(entry['role']) ?? '',
      workspaceId,
      ...sessionId === undefined || sessionId === '' ? {} : { sessionId },
      createdAt,
    })
  }
  return records
}

/**
 * Trim a draft the way it is saved: a name and role without outer whitespace, and an avatar of its first character
 * (one emoji, including a joined one, counts as one character).
 * @param draft - the editor's values.
 * @returns the values to save.
 */
export function normalizeDraft(draft: AssistantDraft): AssistantDraft {
  return {
    name: draft.name.trim(),
    avatar: firstGrapheme(draft.avatar.trim()),
    color: draft.color,
    role: draft.role.trim(),
    workspaceId: draft.workspaceId,
  }
}

/**
 * The first user-perceived character of a text.
 * @param value - any text.
 * @returns its first grapheme, or empty for empty text.
 */
export function firstGrapheme(value: string): string {
  const [first] = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)
  return first?.segment ?? ''
}

/**
 * The mark an avatar draws: the saved avatar, else the name's first character in upper case.
 * @param record - the assistant's name and avatar.
 * @returns one grapheme, possibly empty for a nameless record.
 */
export function avatarMark(record: Pick<AssistantRecord, 'name' | 'avatar'>): string {
  return record.avatar !== '' ? record.avatar : firstGrapheme(record.name.trim()).toLocaleUpperCase()
}

/**
 * The first line of a role, for the list's preview.
 * @param role - the saved role.
 * @returns its first non-empty line, or undefined for an empty role.
 */
export function rolePreview(role: string): string | undefined {
  return role.split('\n').map(line => line.trim()).find(line => line !== '')
}

/** How a row describes its assistant's Session. */
export type AssistantState = 'running' | 'waiting' | 'failed' | 'unread' | 'idle'

/**
 * The state a row shows for its Session's status: a question waiting on the person comes first, then a running
 * turn, then an unread failure, then an unread reply.
 * @param status - the Session's status, or undefined for none.
 * @returns the row state.
 */
export function assistantState(status: SessionStatus | undefined): AssistantState {
  if (status === undefined) return 'idle'
  if (status.pendingInteraction !== undefined) return 'waiting'
  if (status.running === true) return 'running'
  if (status.completionUnread && status.completionFailed) return 'failed'
  if (status.completionUnread) return 'unread'
  return 'idle'
}

/** The dot each row state draws. */
export const STATE_DOT: Readonly<Record<AssistantState, StateDotState>> = {
  running: 'ongoing',
  waiting: 'warning',
  failed: 'error',
  unread: 'done',
  idle: 'idle',
}

/**
 * Add a record at the end of the roster, replacing one with the same id.
 * @param roster - the saved records.
 * @param record - the record to add.
 * @returns the next roster.
 */
export function withRecord(roster: readonly AssistantRecord[], record: AssistantRecord): AssistantRecord[] {
  const index = roster.findIndex(item => item.id === record.id)
  if (index < 0) return [...roster, record]
  return roster.map((item, at) => at === index ? record : item)
}

/**
 * Change one record in place.
 * @param roster - the saved records.
 * @param id - the record to change.
 * @param change - the fields to replace.
 * @returns the next roster, unchanged when no record has the id.
 */
export function patchRecord(
  roster: readonly AssistantRecord[], id: string, change: Partial<Omit<AssistantRecord, 'id' | 'createdAt'>>,
): AssistantRecord[] {
  return roster.map((item) => {
    if (item.id !== id) return item
    const { sessionId, ...rest } = { ...item, ...change }
    return sessionId === undefined ? rest : { ...rest, sessionId }
  })
}

/**
 * Remove one record.
 * @param roster - the saved records.
 * @param id - the record to remove.
 * @returns the next roster.
 */
export function withoutRecord(roster: readonly AssistantRecord[], id: string): AssistantRecord[] {
  return roster.filter(item => item.id !== id)
}
