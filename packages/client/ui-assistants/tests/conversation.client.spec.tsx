// @vitest-environment jsdom
/** The selected assistant's embedded conversation, its Chat-only view, and the navigation row icons. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SessionListState, SessionSnapshot } from '@nexcorecode/harness-api-session-controller/client'
import type { ConversationSnapshot, ConversationViewsProps } from '@nexcorecode/harness-client-ui-conversation/client'
import { conversationSnapshot, sessionSnapshot } from '@nexcorecode/harness-client-test-runtime'
import type { RenderFactorySlot } from '@nexcorecode/harness-client-ui-slots'
import type { SessionId } from '@nexcorecode/harness-session/types'
import { brandString } from '@nexcorecode/harness-brand'
import {
  AssistantChatView, AssistantConversation, type AssistantConversationProps,
} from '../src/client/AssistantConversation.tsx'
import { AssistantsPanelIcon, CodePanelIcon } from '../src/client/PanelIcons.tsx'

afterEach(cleanup)

const S1 = brandString<SessionId>('s1')

/** A selector hook over one fixed value. */
function fixed<T>(value: T) {
  return <R,>(select: (snapshot: T) => R): R => select(value)
}

type Facts = Partial<Pick<SessionSnapshot, 'blank' | 'awaitingFirstTurn' | 'running' | 'promptAttempted' | 'openState'>>
const blank: Facts = { blank: true, awaitingFirstTurn: true, openState: 'open' }

function renderConversation(facts: Facts, options: { readonly active?: boolean; readonly listedBlank?: boolean } = {}) {
  const session: SessionSnapshot = { ...sessionSnapshot(S1), ...facts }
  const conversation: ConversationSnapshot = conversationSnapshot({
    activeTargets: new Set(options.active === true ? ['chat'] : []),
  })
  const summary = { id: S1, displayTitle: 'S1', running: false, blank: options.listedBlank ?? false, updatedAt: 0, retainedBy: {} }
  const sessions: SessionListState = {
    ids: [S1], byId: options.listedBlank === undefined ? {} : { [S1]: summary }, phase: 'ready', projectionsBySession: {},
  }
  const factory: unknown[][] = []
  const renderFactorySlot: RenderFactorySlot = (...args) => {
    factory.push(args)
    return null
  }
  const onWorkspaceSelected = vi.fn(async () => {})
  const props = {
    sessionId: S1, useSession: fixed(session), useConversation: fixed(conversation), useSessions: fixed(sessions),
    renderFactorySlot, headline: 'Talk to Writer', onWorkspaceSelected,
  }
  const view = render(<AssistantConversation {...props as AssistantConversationProps} />)
  return { view, factory, onWorkspaceSelected }
}

describe('AssistantConversation', () => {
  it.each([
    ['active once a target runs', blank, { active: true }, 'active', false],
    ['active once the Session has turns', { blank: false, awaitingFirstTurn: false }, {}, 'active', false],
    ['active while it runs', { ...blank, running: true }, {}, 'active', false],
    ['active once a prompt was attempted', { ...blank, promptAttempted: true }, {}, 'active', false],
    ['settling while a Session not known to be blank opens', { ...blank, openState: 'loading' }, {}, 'settling', false],
    ['a hero while a Session listed as blank opens', { ...blank, openState: 'loading' }, { listedBlank: true }, 'hero', true],
    ['a hero once a blank Session opened', { blank: false, awaitingFirstTurn: true }, { listedBlank: false }, 'hero', true],
    ['active when a blank Session failed to open', { ...blank, openState: 'error' }, {}, 'active', false],
  ] as const)('shows the conversation as %s', (_label, facts, options, phase, hero) => {
    const b = renderConversation(facts, options)
    expect(b.view.container.querySelector(`[data-assistant-conversation="${S1}"]`)).not.toBeNull()
    expect(b.factory).toEqual([['conversation.content', {
      variant: 'embedded', phase, hero, headline: 'Talk to Writer', onWorkspaceSelected: b.onWorkspaceSelected,
    }, { slots: { views: AssistantChatView } }]])
  })

  it('shows only the Chat view of the conversation', () => {
    const calls: [string, object][] = []
    const renderSlot = ((key: string, owner: object) => {
      calls.push([key, owner])
      return <p>chat view</p>
    }) as ConversationViewsProps['renderSlot']
    const view = render(<AssistantChatView {...{ renderSlot } as ConversationViewsProps} />)
    expect(calls).toEqual([['conversation.session', { view: 'chat' }]])
    expect(view.getByText('chat view')).toBeTruthy()
  })
})

describe('panel icons', () => {
  it('draws a decorative glyph at the size the sidebar asks for', () => {
    for (const Icon of [CodePanelIcon, AssistantsPanelIcon]) {
      const view = render(<Icon {...{ size: 20 } as Partial<Parameters<typeof Icon>[0]> as Parameters<typeof Icon>[0]} />)
      const svg = view.container.querySelector('svg')
      expect(svg?.getAttribute('width')).toBe('20')
      view.unmount()
    }
  })
})
