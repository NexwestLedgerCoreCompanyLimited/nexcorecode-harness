import { describe, expect, it } from 'vitest'
import type { SessionStatus } from '@nexcorecode/harness-client-ui-session-status/client'
import type { AssistantRecord } from '../src/types.ts'
import {
  assistantState, avatarMark, firstGrapheme, normalizeDraft, patchRecord, readRoster, rolePreview, STATE_DOT,
  withoutRecord, withRecord,
} from '../src/client/roster.ts'

const base: AssistantRecord = { id: 'a1', name: 'Writer', avatar: '', color: 'blue', role: '', workspaceId: 'w1', createdAt: 't0' }

function status(patch: Partial<SessionStatus>): SessionStatus {
  return { running: false, pendingInteraction: undefined, completionUnread: false, completionFailed: false, ...patch }
}

describe('readRoster', () => {
  it('reads nothing from an absent or non-list value', () => {
    expect(readRoster(undefined)).toEqual([])
    expect(readRoster({ roster: [] })).toEqual([])
  })

  it('keeps well-formed records once each, fills defaults, and drops an empty Session', () => {
    const roster = readRoster([
      null,
      'text',
      { ...base, sessionId: 's1', color: 'red', role: 'Write', avatar: '✍️' },
      { ...base, name: 'Duplicate' },
      { id: '', name: 'x', workspaceId: 'w', createdAt: 't' },
      { id: 'a2', workspaceId: 'w', createdAt: 't' },
      { id: 'a3', name: 'No workspace', createdAt: 't' },
      { id: 'a4', name: 'No time', workspaceId: 'w' },
      { id: 'a5', name: 'Plain', workspaceId: 'w', createdAt: 't', color: 'purple', sessionId: '' },
    ])
    expect(roster).toEqual([
      { ...base, sessionId: 's1', color: 'red', role: 'Write', avatar: '✍️' },
      { id: 'a5', name: 'Plain', avatar: '', color: 'blue', role: '', workspaceId: 'w', createdAt: 't' },
    ])
  })
})

describe('draft helpers', () => {
  it('trims the name and role and keeps the avatar\'s first character', () => {
    expect(normalizeDraft({ name: '  Ads  ', avatar: ' 👩‍💻x ', color: 'amber', role: '\n Run ads \n', workspaceId: 'w1' }))
      .toEqual({ name: 'Ads', avatar: '👩‍💻', color: 'amber', role: 'Run ads', workspaceId: 'w1' })
    expect(firstGrapheme('')).toBe('')
  })

  it('draws the saved avatar, else the name\'s first letter in upper case', () => {
    expect(avatarMark({ name: 'writer', avatar: '' })).toBe('W')
    expect(avatarMark({ name: 'writer', avatar: '✍️' })).toBe('✍️')
    expect(avatarMark({ name: '   ', avatar: '' })).toBe('')
  })

  it('previews the first non-empty line of a role', () => {
    expect(rolePreview('\n  \n First line \nSecond')).toBe('First line')
    expect(rolePreview('  ')).toBeUndefined()
  })
})

describe('assistantState', () => {
  it('orders a waiting question before a running turn, a failure before an unread reply', () => {
    expect(assistantState(undefined)).toBe('idle')
    expect(assistantState(status({ pendingInteraction: { kind: 'approval' } as never, running: true }))).toBe('waiting')
    expect(assistantState(status({ running: true, completionUnread: true }))).toBe('running')
    expect(assistantState(status({ completionUnread: true, completionFailed: true }))).toBe('failed')
    expect(assistantState(status({ completionUnread: true }))).toBe('unread')
    expect(assistantState(status({ completionFailed: true }))).toBe('idle')
    expect(STATE_DOT).toEqual({ running: 'ongoing', waiting: 'warning', failed: 'error', unread: 'done', idle: 'idle' })
  })
})

describe('roster edits', () => {
  const other: AssistantRecord = { ...base, id: 'a2', name: 'Other' }

  it('appends a new record and replaces one with the same id in place', () => {
    expect(withRecord([base], other)).toEqual([base, other])
    expect(withRecord([base, other], { ...base, name: 'Renamed' })).toEqual([{ ...base, name: 'Renamed' }, other])
  })

  it('patches one record, sets and forgets its Session, and leaves others as they were', () => {
    const linked = patchRecord([base, other], 'a1', { sessionId: 's1' })
    expect(linked).toEqual([{ ...base, sessionId: 's1' }, other])
    expect(linked[1]).toBe(other)
    expect(patchRecord([base], 'a1', { name: 'New' })[0]).not.toHaveProperty('sessionId')
    expect(patchRecord(linked, 'a1', { name: 'New' })[0]).toEqual({ ...base, name: 'New', sessionId: 's1' })
  })

  it('removes one record', () => {
    expect(withoutRecord([base, other], 'a1')).toEqual([other])
  })
})
