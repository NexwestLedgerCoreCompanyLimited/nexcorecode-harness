/**
 * Assistant roster plugin, node half. The roster is this plugin's configuration: its volatile field reaches the
 * browser through the synced Config, and the browser writes it through the settings Remote under this entry's id.
 */
import z from '@nexcorecode/schemastery'
import type { AssistantsConfig } from './types.ts'

/** Assistant roster preferences; the browser receives them through its synced Config. */
export type Config = AssistantsConfig

/** Assistant roster preferences projected to the browser. */
export const Config = z.object({
  roster: z.array(z.object({
    id: z.string().required(),
    name: z.string().required(),
    avatar: z.string().default(''),
    color: z.union(['blue', 'green', 'amber', 'red', 'gray']).default('blue'),
    role: z.string().default(''),
    workspaceId: z.string().required(),
    sessionId: z.string(),
    createdAt: z.string().required(),
  })).default([]).volatile(),
})

/** Register the browser plugin without Host behavior. */
export function apply(): void {}
