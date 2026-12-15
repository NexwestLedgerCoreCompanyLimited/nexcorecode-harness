/** The Assistants page's extension slot and the props its owner passes. */
import type { WorkspaceSelectedHandler } from '@nexcorecode/harness-client-ui-conversation/client'

/** Owner props of `assistants.conversation`. */
export interface AssistantsConversationProps {
  /** Headline of a conversation before its first message, naming the assistant. */
  readonly headline: string
  /** What a Workspace picked before the first message does; the page keeps the assistant's own Workspace. */
  readonly onWorkspaceSelected: WorkspaceSelectedHandler
}

declare module '@nexcorecode/harness-client-ui-slots' {
  interface SlotMap {
    /** The selected assistant's conversation, in the Session the Assistants page shows. */
    'assistants.conversation': { kind: 'single'; scope: 'session'; owner: AssistantsConversationProps }
  }
}
