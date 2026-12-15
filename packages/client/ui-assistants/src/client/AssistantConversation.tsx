/**
 * The selected assistant's conversation: the shared conversation content in its embedded form, showing the Chat view
 * only, with the New Session hero until the first message lands.
 */
import type { ReactNode } from 'react'
import type { ConversationViewsProps } from '@nexcorecode/harness-client-ui-conversation/client'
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
 * Render the shared conversation content for the assistant's Session.
 * @param props - the Session, its conversation state, and the page's headline and Workspace handler.
 * @returns the embedded conversation.
 */
export function AssistantConversation({
  sessionId, useSession, useConversation, useSessions, renderFactorySlot, headline, onWorkspaceSelected,
}: AssistantConversationProps): ReactNode {
  const session = useSession(value => value)
  const conversation = useConversation(value => value)
  const active = conversation.activeTargets.size > 0 || (!session.blank && !session.awaitingFirstTurn) || session.running
  const blankSummary = useSessions(state => state.byId[sessionId]?.blank)
  const settling = !active && !session.promptAttempted && session.openState === 'loading' && blankSummary !== true
  const hero = !active && !session.promptAttempted && (session.openState === 'open' || blankSummary === true)
  const phase = settling ? 'settling' : hero ? 'hero' : 'active'
  return (
    <div className={css.conversation} data-assistant-conversation={sessionId}>
      {renderFactorySlot('conversation.content', { variant: 'embedded', phase, hero, headline, onWorkspaceSelected }, {
        slots: { views: AssistantChatView },
      })}
    </div>
  )
}
