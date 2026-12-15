/**
 * The Assistants page and the Code/Assistants rows above the Sidebar's other pages.
 *
 * Code keeps the existing conversation panel. Assistants is a main panel of its own: a list of named assistants, each
 * with an avatar, a role, its own Session in a chosen Workspace, and its live status, and the selected assistant's
 * conversation embedded beside the list. The roster is this plugin's synced Config field, written through the
 * settings Remote under the plugin's profile entry; each assistant's conversation is an ordinary Session, created and
 * briefed through the Session Controller, so it also stays reachable from Code.
 */
import type { Context as ClientContext } from '@nexcorecode/cordis'
import type {} from '@nexcorecode/harness-api-remote-access/client'
import type {} from '@nexcorecode/harness-api-remotes/client'
import type {} from '@nexcorecode/harness-api-workspace-controller/client'
import type {} from '@nexcorecode/harness-settings/types'
import type {} from '@nexcorecode/harness-client-locale/client'
import type {} from '@nexcorecode/harness-client-ui-renderer/client'
import type {} from '@nexcorecode/harness-client-ui-sidebar/client'
import type {} from '@nexcorecode/harness-client-ui-workspace/client'
import type { MainPanelId } from '@nexcorecode/harness-client-ui-layout/client'
import type { SyncedConfig } from '@nexcorecode/harness-client-config/types'
import type { WorkspaceId } from '@nexcorecode/harness-api-workspace-controller/types'
import type { SessionId } from '@nexcorecode/harness-session/types'
import { randomUUID } from '@nexcorecode/harness-util-crypto'
import type { AssistantsConfig, AssistantRecord } from '../types.ts'
import { createAssistantActions, type AssistantHost } from './actions.ts'
import { AssistantConversation } from './AssistantConversation.tsx'
import { AssistantsPage, type AssistantsInjected } from './AssistantsPage.tsx'
import { de, en, es, fr, ja, NS, pt, ru, zh, type AssistantsKey } from './locales.ts'
import { AssistantsPanelIcon, CodePanelIcon } from './PanelIcons.tsx'
import { readRoster } from './roster.ts'

declare module '@nexcorecode/harness-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Assistants page copy. */
    assistants: AssistantsKey
  }
}

declare module '@nexcorecode/harness-api-session-controller/client' {
  interface SessionReferenceSourceMap {
    /** The Assistants page's hold on the selected assistant's conversation, and its briefing writes. */
    assistants: unknown
  }
}

/** Settings namespace of the roster: the plugin's profile entry id. */
export const SETTINGS_NS = 'ui-assistants'
/** Main panel and Sidebar row of the Assistants page. */
export const ASSISTANTS_PANEL = 'assistants' as MainPanelId
/** Main panel key of the existing conversation, which the Code row selects. */
export const CODE_PANEL = 'conversation' as MainPanelId

/** Services the page and its rows read. */
export const inject = ['slots', 'locale', 'remote', 'remoteAccess', 'sessions', 'uiWorkspace']

/**
 * Build the Host operations the page's actions run on.
 * @param ctx - browser services.
 * @returns the settings, Session, and copy operations.
 */
export function createAssistantHost(ctx: ClientContext): AssistantHost {
  const t = ctx.locale.bind(NS)
  return {
    read: async () => {
      const result = await ctx.remote.settings.describe()
      if (!result.ok) throw new Error(result.error.message)
      const view = result.value.namespaces.find(item => item.ns === SETTINGS_NS)
      if (view === undefined) throw new Error(t('error.unavailable'))
      const value = view.value
      const roster = value !== null && typeof value === 'object' && !Array.isArray(value) ? value.roster : undefined
      return { roster: readRoster(roster), revision: view.revision }
    },
    write: async (roster, revision) => {
      const result = await ctx.remote.settings.update(SETTINGS_NS, { roster: roster.map(record => ({ ...record })) }, revision)
      if (result.ok) return { ok: true }
      return { ok: false, stale: result.error.code === 'settings/conflict', message: result.error.message }
    },
    createSession: workspaceId => ctx.sessions.create({ workspaceId: workspaceId as WorkspaceId }),
    brief: (sessionId, title, message) => ctx.sessions.using(sessionId, { source: 'assistants' }, async (reference) => {
      const { session } = await reference.ready
      if (title !== undefined) {
        const renamed = await session.rename(title)
        if (!renamed.ok) throw new Error(renamed.error.message)
      }
      if (message === '') return
      const sent = await session.prompt([{ type: 'text', text: message }], 'queue')
      if (!sent.ok) throw new Error(sent.error.message)
    }),
    newId: () => randomUUID(),
    now: () => new Date().toISOString(),
    introMessage: (record: AssistantRecord) => t('message.intro', { name: record.name, role: record.role }),
    updateMessage: (record: AssistantRecord) => t('message.update', { role: record.role }),
  }
}

/**
 * Register the Code and Assistants rows and the Assistants page while the current Peer may write settings.
 * @param ctx - browser services.
 * @param config - the synced roster.
 */
export function apply(ctx: ClientContext, config: SyncedConfig<AssistantsConfig>): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'ui-assistants: dictionaries')
  const t = ctx.locale.bind(NS)
  const host = createAssistantHost(ctx)
  ctx.effect(() => ctx.remoteAccess.whenAccess('settings/update', function* () {
    const actions = createAssistantActions(host)
    yield ctx.slots.inject('main', () => ctx.slots.register({
      name: 'main',
      key: ASSISTANTS_PANEL,
      locale: NS,
      inject: (): AssistantsInjected => ({
        hooks: { roster: config.roster },
        actions,
        retain: sessionId => ctx.sessions.retain(sessionId, { source: 'assistants' }),
        openInCode: (sessionId: SessionId) => { ctx.uiWorkspace.openSession(sessionId) },
      }),
      children: { 'assistants.conversation': { kind: 'single', scope: 'session' } },
    }, AssistantsPage))
    yield ctx.slots.inject('assistants.conversation', () => ctx.slots.register({
      name: 'assistants.conversation', locale: NS,
    }, AssistantConversation))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist', id: CODE_PANEL, order: -20, locale: NS, label: () => t('panel.code'),
    }, CodePanelIcon))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist', id: ASSISTANTS_PANEL, order: -10, locale: NS, label: () => t('panel.assistants'),
    }, AssistantsPanelIcon))
  }), 'ui-assistants: page')
}
