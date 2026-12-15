/**
 * The selected assistant's conversation: the shared conversation content in its embedded form, showing the Chat view
 * only, with the New Session hero until the first message lands.
 */
import type { ReactNode } from 'react'
import type { ConversationSnapshot, ConversationViewsProps } from '@nexcorecode/harness-client-ui-conversation/client'
import type { SessionSnapshot } from '@nexcorecode/harness-api-session-controller/client'
import type { PropsRenderFactories, PropsRuntime } from '@nexcorecode/harness-client-ui-slots'
import type {} from './slots.ts'
import css from './AssistantsPage.module.css'

/**
 * The Chat view only, which the embedded conversation shows.
 * @param props - the conversation's view position.
 * @returns the chat transcript and composer.
 */
export function AssistantChatView(props: ConversationViewsProps): ReactNode {
  return <>{props.renderSlot('conversation.session', { view: 'chat' })}</>
}

/** Full props of the embedded conversation. */
export type AssistantConversationProps = PropsRuntime<'assistants.conversation'> & PropsRenderFactories

/**
 * Pick the embedded conversation's phase: settling while a Session that may be blank still loads, the New Session hero
 * while it is blank and open, and the transcript once anything has started.
 * @param session - the Session's lifecycle state.
 * @param conversation - the conversation's target activity.
 * @param listedBlank - whether the Session list reports the Session as blank.
 * @returns the phase passed to the conversation content.
 */
export function embeddedPhase(
  session: SessionSnapshot,
  conversation: ConversationSnapshot,
  listedBlank: boolean | undefined,
): 'settling' | 'hero' | 'active' {
  const started = session.running || conversation.activeTargets.size > 0 || session.promptAttempted
    || !(session.blank || session.awaitingFirstTurn)
  if (started) return 'active'
  if (session.openState === 'open' || listedBlank === true) return 'hero'
  return session.openState === 'loading' ? 'settling' : 'active'
}

/**
 * Render the shared conversation content for the assistant's Session.
 * @param props - the Session, its conversation state, and the page's headline and Workspace handler.
 * @returns the embedded conversation.
 */
export function AssistantConversation({
  sessionId, useSession, useConversation, useSessions, renderFactorySlot, headline, onWorkspaceSelected,
}: AssistantConversationProps): ReactNode {
  const session = useSession(value => value)
  const phase = embeddedPhase(session, useConversation(value => value), useSessions(state => state.byId[sessionId]?.blank))
  const hero = phase === 'hero'
  return (
    <div className={css.conversation} data-assistant-conversation={sessionId}>
      {renderFactorySlot('conversation.content', { variant: 'embedded', phase, hero, headline, onWorkspaceSelected }, {
        slots: { views: AssistantChatView },
      })}
    </div>
  )
}
