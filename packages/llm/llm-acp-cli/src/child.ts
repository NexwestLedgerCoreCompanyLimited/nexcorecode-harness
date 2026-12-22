/**
 * One hidden CLI child speaking Agent Client Protocol over stdio, owned for a
 * single model call: spawn, handshake, model selection, prompt, and quiescent
 * teardown. The child never reaches the user's terminal; its protocol output is
 * the only thing read, and its diagnostics ride the parent's stderr.
 *
 * @module @nexcorecode/harness-llm-acp-cli/child
 */

import { Readable as NodeReadable, Writable as NodeWritable } from 'node:stream'
import {
  client as createAcpClientApp,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
  type ContentBlock as AcpContentBlock,
  type McpServer,
  type SessionConfigOption,
  type SessionUpdate,
  type StopReason,
} from '@agentclientprotocol/sdk'
import type { SubprocessHandle, SubprocessSpawnSpec } from '@nexcorecode/harness-subprocess'
import type { ResolvedAcpCliProviderProfile } from './config.ts'

/** One model the child offers through its `model` session config option. */
export interface AcpChildModel {
  /** Config option value, `provider/model`. */
  id: string
  /** Human-readable name the child shows. */
  name: string
  /** Provider prefix of {@link id}, when the value carries one. */
  provider?: string
}

/** Low-level ACP events one prompt produces, in arrival order. */
export type AcpChildEvent =
  | { type: 'message'; text: string }
  | { type: 'thought'; text: string }
  | { type: 'tool-call'; id: string; title: string; kind?: string; status: string; arguments?: string }
  | { type: 'usage'; used: number; size: number }
  | { type: 'permission'; toolKind: string; decision: 'allowed' | 'denied' }

/** Facts resolved from the child's session before the prompt runs. */
export interface AcpChildSession {
  /** Opaque child session id. */
  sessionId: string
  /** Every model the child offers, in its own order. */
  models: readonly AcpChildModel[]
  /** The model value the session currently uses. */
  currentModel?: string
}

/** Options of {@link runAcpPrompt}. */
export interface AcpChildOptions {
  /** Resolved provider profile (command, args, cwd, model, permission, env). */
  profile: ResolvedAcpCliProviderProfile
  /** Spawn function from the subprocess seam. */
  spawn: (spec: SubprocessSpawnSpec) => SubprocessHandle
  /** The prompt text sent to the child. */
  prompt: readonly AcpContentBlock[]
  /** Caller cancellation; aborts the child and settles the work. */
  signal?: AbortSignal
  /** Receives each protocol event as it arrives. */
  onEvent: (event: AcpChildEvent) => void
  /** MCP servers mounted into the session, in the child's order. */
  mcpServers?: McpServer[]
  /** Optional model pin checked/selected after `session/new`. */
  model?: string
}

/** One completed prompt run. */
export interface AcpPromptResult {
  /** Terminal reason the child reported. */
  stopReason: StopReason
  /** Models the session offered when it started. */
  session: AcpChildSession
}

/**
 * Models offered by one `model` config option of a session response.
 * @param configOptions - the session's advertised configuration options.
 * @returns the flattened model list and the current value, when offered.
 */
export function sessionModels(configOptions: readonly SessionConfigOption[] | null | undefined): {
  models: AcpChildModel[]
  currentModel?: string
} {
  const option = configOptions?.find(entry => entry.id === 'model' && entry.type === 'select')
  if (option === undefined || option.type !== 'select') return { models: [] }
  const entries = option.options.flatMap(entry => ('group' in entry ? entry.options : [entry]))
  return {
    models: entries.map((entry) => {
      const slash = entry.value.indexOf('/')
      return {
        id: entry.value,
        name: entry.name,
        ...slash <= 0 ? {} : { provider: entry.value.slice(0, slash) },
      }
    }),
    currentModel: option.currentValue,
  }
}

/** Text of one ACP content block; non-text blocks contribute nothing. */
function blockText(content: AcpContentBlock): string {
  return content.type === 'text' ? content.text : ''
}

/**
 * Map one session update onto the adapter's low-level events.
 * @param update - the child's session notification payload.
 * @param onEvent - sink for the mapped events.
 */
export function mapSessionUpdate(update: SessionUpdate, onEvent: (event: AcpChildEvent) => void): void {
  switch (update.sessionUpdate) {
    case 'agent_message_chunk': {
      const text = blockText(update.content)
      if (text.length > 0) onEvent({ type: 'message', text })
      return
    }
    case 'agent_thought_chunk': {
      const text = blockText(update.content)
      if (text.length > 0) onEvent({ type: 'thought', text })
      return
    }
    case 'tool_call': {
      const kind = update.kind ?? undefined
      onEvent({
        type: 'tool-call',
        id: update.toolCallId,
        title: update.title,
        ...kind === undefined ? {} : { kind },
        status: update.status ?? 'pending',
        ...update.rawInput === undefined ? {} : { arguments: JSON.stringify(update.rawInput) },
      })
      return
    }
    case 'tool_call_update': {
      const call = update
      onEvent({
        type: 'tool-call',
        id: call.toolCallId,
        title: call.title ?? '',
        ...call.kind === undefined || call.kind === null ? {} : { kind: call.kind },
        status: call.status ?? 'pending',
        ...call.rawInput === undefined ? {} : { arguments: JSON.stringify(call.rawInput) },
      })
      return
    }
    case 'usage_update': {
      onEvent({ type: 'usage', used: update.used, size: update.size })
      return
    }
    default:
      // Other updates (plan, modes, commands, compaction) carry no model context.
      return
  }
}

/** Choose the first allow-shaped option the child offered, if any. */
function allowOption(options: readonly { optionId: string; kind: string }[]): string | undefined {
  return options.find(option => option.kind === 'allow_once' || option.kind === 'allow_always')?.optionId
}

/**
 * Run one prompt through a hidden CLI child.
 *
 * The child is spawned through the subprocess seam with piped protocol
 * streams, driven through ACP initialize → session/new → (model selection) →
 * session/prompt, and torn down at the end: stdin EOF first, then the seam's
 * terminate escalation. A caller abort notifies `session/cancel` and tears the
 * child down; the returned stop reason is `cancelled` in that case.
 *
 * @param options - profile, spawn function, prompt, cancellation, MCP servers, and event sink.
 * @returns the terminal stop reason and the session's model list.
 */
export async function runAcpPrompt(options: AcpChildOptions): Promise<AcpPromptResult> {
  const { profile } = options
  const env: Record<string, string> = { ...profile.env }
  const child = options.spawn({
    argv: [profile.command, ...profile.args],
    cwd: profile.cwd ?? process.cwd(),
    stdio: { stdin: 'pipe', stdout: 'pipe', stderr: 'inherit' },
    graceMs: profile.disposeGraceMs,
    env,
    ...options.signal === undefined ? {} : { signal: options.signal },
  })
  if (child.stdin === undefined || child.stdout === undefined) {
    throw new Error('llm-acp-cli: subprocess implementation dropped a piped protocol stream')
  }

  const cancelled = { value: false }
  let sessionId: string | undefined
  let session: AcpChildSession = { sessionId: '', models: [] }
  let stopReason: StopReason = 'cancelled'

  const clientApp = createAcpClientApp({ name: 'nexcorecode-harness-llm-acp-cli' })
    .onNotification(methods.client.session.update, ({ params }) => {
      mapSessionUpdate(params.update, options.onEvent)
      return Promise.resolve()
    })
    .onRequest(methods.client.session.requestPermission, ({ params }) => {
      const toolKind = params.toolCall.kind ?? 'unknown'
      if (profile.permission === 'allow') {
        const optionId = allowOption(params.options)
        if (optionId !== undefined) {
          options.onEvent({ type: 'permission', toolKind, decision: 'allowed' })
          return Promise.resolve({ outcome: { outcome: 'selected', optionId } })
        }
      }
      options.onEvent({ type: 'permission', toolKind, decision: 'denied' })
      return Promise.resolve({ outcome: { outcome: 'cancelled' } })
    })

  const connection = clientApp.connect(ndJsonStream(
    NodeWritable.toWeb(child.stdin) as WritableStream<Uint8Array>,
    NodeReadable.toWeb(child.stdout) as ReadableStream<Uint8Array>,
  ))
  const agent = connection.agent

  const onAbort = (): void => {
    if (cancelled.value) return
    cancelled.value = true
    if (sessionId !== undefined) {
      void agent.notify(methods.agent.session.cancel, { sessionId }).catch(() => { /* child gone */ })
    }
  }
  options.signal?.addEventListener('abort', onAbort, { once: true })

  try {
    await agent.request(methods.agent.initialize, {
      protocolVersion: PROTOCOL_VERSION,
      clientCapabilities: {},
    })
    const created = await agent.request(methods.agent.session.new, {
      cwd: profile.cwd ?? process.cwd(),
      mcpServers: options.mcpServers ?? [],
    })
    sessionId = created.sessionId
    const offered = sessionModels(created.configOptions)
    session = {
      sessionId,
      models: offered.models,
      ...offered.currentModel === undefined ? {} : { currentModel: offered.currentModel },
    }
    const wanted = options.model ?? profile.model
    if (wanted !== undefined && offered.currentModel !== wanted) {
      const match = offered.models.find(model => model.id === wanted)
      if (match === undefined) {
        throw new Error(`llm-acp-cli: the child does not offer model "${wanted}"`)
      }
      await agent.request(methods.agent.session.setConfigOption, {
        sessionId,
        configId: 'model',
        value: match.id,
      })
    }
    if (cancelled.value) throw new Error('llm-acp-cli: request cancelled before the prompt started')
    const response = await agent.request(methods.agent.session.prompt, { sessionId, prompt: [...options.prompt] })
    stopReason = response.stopReason
    return { stopReason, session }
  } finally {
    options.signal?.removeEventListener('abort', onAbort)
    await disposeAcpChild(child, profile.disposeEofGraceMs)
  }
}

/** Bounded managed-range exit wait: observes the handle's range until empty or `ms` elapses. */
async function rangeExitsWithin(child: SubprocessHandle, ms: number): Promise<boolean> {
  const controller = new AbortController()
  const timer = setTimeout(() => { controller.abort() }, ms)
  try {
    return await child.waitForExit(controller.signal)
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Cooperative teardown ladder: stdin EOF (the child's window to flush), then
 * the seam's terminate escalation (SIGTERM → grace → SIGKILL) with its
 * whole-range exit proof.
 * @param child - the spawned CLI child.
 * @param eofGraceMs - tier-1 window after stdin EOF.
 */
export async function disposeAcpChild(child: SubprocessHandle, eofGraceMs: number): Promise<void> {
  const failures: Error[] = []
  child.stdin?.end()
  let exited = false
  try {
    exited = await rangeExitsWithin(child, eofGraceMs)
  } catch (error: unknown) {
    failures.push(error instanceof Error ? error : new Error(String(error)))
  }
  if (exited) return
  child.terminate()
  try {
    await child.waitForExit()
  } catch (error: unknown) {
    failures.push(error instanceof Error ? error : new Error(String(error)))
  }
  if (failures.length === 1) throw failures[0] as Error
  if (failures.length > 1) throw new AggregateError(failures, 'ACP CLI child teardown failed')
}
