/** The round mark that stands for an assistant in its row, its header, and its editor. */
import type { ReactNode } from 'react'
import type { AssistantColor } from '../types.ts'
import css from './AssistantsPage.module.css'

/**
 * Render a decorative avatar; the assistant's name beside it carries the meaning.
 * @param props - the mark to draw, its fill, and its size.
 * @returns the avatar.
 */
export function AssistantAvatar({ mark, color, size = 'small' }: {
  readonly mark: string
  readonly color: AssistantColor
  readonly size?: 'small' | 'large'
}): ReactNode {
  return <span className={css.avatar} data-color={color} data-size={size} aria-hidden="true">{mark}</span>
}
