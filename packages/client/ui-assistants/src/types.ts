/** Assistant roster configuration shared by the Host and Client faces; types only. */
import type { Volatile } from '@nexcorecode/cordis'

/** Avatar fill of an assistant, named for the semantic theme color it uses. */
export type AssistantColor = 'blue' | 'green' | 'amber' | 'red' | 'gray'

/** One saved assistant: a named, briefed conversation that runs in a Workspace. */
export interface AssistantRecord {
  /** Stable identity the page selects by. */
  id: string
  /** Name shown in the list and given to the assistant's Session as its title. */
  name: string
  /** One emoji or short mark drawn in the avatar; empty draws the name's first letter. */
  avatar: string
  /** Avatar fill. */
  color: AssistantColor
  /** Standing instructions sent to the assistant as its first message, and again after each change. */
  role: string
  /** Workspace the assistant's Session runs in. */
  workspaceId: string
  /** The assistant's Session, absent until its first Session is created. */
  sessionId?: string
  /** ISO-8601 creation instant. */
  createdAt: string
}

/** Assistant roster preferences; the browser receives every field through its synced Config. */
export interface AssistantsConfig {
  /** Saved assistants in list order. */
  roster: Volatile<AssistantRecord[]>
}
