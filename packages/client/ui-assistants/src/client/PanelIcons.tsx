/** Decorative occupants of the Code and Assistants navigation rows; the sidebar owns their accessible labels. */
import { IconCodeOutlineRegular, IconUsersOutlineRegular } from '@nexcorecode/harness-client-ui-primitives'
import type { PropsRuntime } from '@nexcorecode/harness-client-ui-slots'
import type {} from '@nexcorecode/harness-client-ui-sidebar/client'

/**
 * Render the code glyph at the size the sidebar asks for.
 * @param props - the sidebar's icon share.
 * @returns decorative code icon.
 */
export function CodePanelIcon({ size }: PropsRuntime<'sidebar.panellist'>) {
  return <IconCodeOutlineRegular size={size} />
}

/**
 * Render the people glyph at the size the sidebar asks for.
 * @param props - the sidebar's icon share.
 * @returns decorative assistants icon.
 */
export function AssistantsPanelIcon({ size }: PropsRuntime<'sidebar.panellist'>) {
  return <IconUsersOutlineRegular size={size} />
}
