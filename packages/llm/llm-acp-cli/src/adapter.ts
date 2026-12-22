/**
 * LLM seam adapter over a local CLI agent speaking Agent Client Protocol.
 * Every model call spawns the CLI as a hidden child, sends the conversation as
 * one ACP prompt, and translates the child's session updates into harness
 * stream chunks. Tool requests from the child are executed by the harness's own
 * tool executor through an in-process MCP bridge, so the CLI borrows this
 * harness's tools instead of its own.
 *
 * @module @nexcorecode/harness-llm-acp-cli/adapter
 */

import { randomUUID } from 'node:crypto'
import { LlmAdapter, LlmError } from '@nexcorecode/harness-llm'
import type {
  ContentBlock,
  GenerateOptions,
  FinishReason,
  LlmModelInfo,
  LlmProviderInfo,
  StreamChunk,
  ToolSchema,
} from '@nexcorecode/harness-llm'
import { brandString } from '@nexcorecode/harness-brand'
import type { ToolCallId } from '@nexcorecode/harness-llm'
import { idleWatchdog, timeoutOf } from '@nexcorecode/harness-timeout'
import type { SubprocessSpawnSpec, SubprocessHandle } from '@nexcorecode/harness-subprocess'
import type { AcpChildEvent, AcpChildModel } from './child.ts'
import { runAcpPrompt } from './child.ts'
import type { ResolvedAcpCliProviderProfile } from './config.ts'
import { startHarnessMcpBridge } from './mcp-bridge.ts'

/** One route's resolved facts, captured at the start of an operation. */
export interface AcpCliRoute {
  /** Resolved provider profile. */
  profile: ResolvedAcpCliProviderProfile
  /** Models the child last advertised, by id. */
  models: ReadonlyMap<string, AcpChildModel>
}

/** Construction options of {@link AcpCliAdapter}. */
export interface AcpCliAdapterOptions {
  /** Current route table; re-read at the start of every operation. */
  routes: () => ReadonlyMap<string, AcpCliRoute>
  /** Spawn function from the subprocess seam. */
  spawn: (spec: SubprocessSpawnSpec) => SubprocessHandle
  /**
   * Execute one harness tool call requested by the child.
   * @param name - tool name the child called.
   * @param argumentsJson - raw JSON arguments string.
   * @param signal - cancellation of the enclosing model call.
   * @returns the tool result text.
   */
  executeTool: (name: string, argumentsJson: string, signal: AbortSignal) => Promise<string>
  /** Idle bound on waiting for the next child event, in milliseconds. */
  streamIdleTimeoutMs: number
  /**
   * Reports the model catalog one prompt's session advertised, so the route
   * table can list it before the next call.
   * @param provider - the route that ran.
   * @param models - the session's model list.
   */
  onSession?: (provider: string, models: readonly AcpChildModel[]) => void
}

/** One streamed text or reasoning block being assembled. */
interface OpenBlock {
  index: number
  type: 'text' | 'reasoning'
  text: string
}

/** Convert one harness content block into prompt text. */
function projectBlock(block: ContentBlock): string | undefined {
  switch (block.type) {
    case 'text':
      return block.text
    case 'reasoning':
      return block.text.length === 0 ? undefined : `[reasoning]\n${block.text}`
    case 'tool-call':
      return `[tool call ${block.name} ${block.arguments}]`
    default:
      return undefined
  }
}

/**
 * Render the harness conversation as one ACP prompt: role-labelled text blocks,
 * with tool results folded in as text the child can read.
 * @param options - the request being dispatched.
 * @returns the ACP prompt content.
 */
export function promptContent(options: GenerateOptions): { type: 'text'; text: string }[] {
  const parts: { type: 'text'; text: string }[] = []
  if (options.system !== undefined && options.system.length > 0) {
    parts.push({ type: 'text', text: options.system })
  }
  for (const message of options.messages) {
    const text = message.content
      .map(block => projectBlock(block))
      .filter((entry): entry is string => entry !== undefined)
      .join('')
    if (text.length === 0) continue
    parts.push({
      type: 'text',
      text: message.role === 'user' ? text : `[${message.role}]\n${text}`,
    })
  }
  return parts
}

/** Whether one advertised model is a zero-price free-tier entry. */
function isFreeModel(model: AcpChildModel): boolean {
  return /free/i.test(model.id) || /free/i.test(model.name)
}

/**
 * Map an ACP terminal stop reason onto a harness finish reason.
 * @param reason - the child's `stopReason`.
 * @returns the harness finish reason; unknown future variants surface as a stop.
 */
export function finishReason(reason: string): FinishReason {
  switch (reason) {
    case 'max_tokens':
      return { kind: 'max-tokens' }
    case 'cancelled':
      return { kind: 'aborted', failure: { message: 'ACP CLI call cancelled', code: 'ABORTED' } }
    case 'refusal':
      return { kind: 'error', failure: { message: 'ACP CLI child refused the prompt', code: 'CONTENT_REFUSED' } }
    default:
      return { kind: 'stop' }
  }
}

/**
 * Adapter driving local CLI agents over ACP for every configured route.
 * Model listing is served from the child's advertised session models, cached
 * per route after the first handshake; the CLI itself never reaches the user.
 */
export class AcpCliAdapter extends LlmAdapter {
  constructor(private readonly options: AcpCliAdapterOptions) {
    super()
  }

  /** The route table captured for one operation. */
  private route(provider: string): AcpCliRoute {
    const route = this.options.routes().get(provider)
    if (route === undefined) {
      throw new LlmError(`llm-acp-cli has no configured route "${provider}"`, 'NO_ADAPTER')
    }
    return route
  }

  override providerInfo(provider: string): LlmProviderInfo {
    const route = this.options.routes().get(provider)
    return { id: provider, name: route?.profile.displayName ?? provider }
  }

  override listModels(provider: string): Promise<readonly LlmModelInfo[]> {
    const route = this.route(provider)
    return Promise.resolve([...route.models.values()].map(model => ({
      provider,
      id: model.id,
      name: model.name,
      inputModalities: ['text'],
      ...isFreeModel(model)
        ? { badge: { text: { en: 'Free', th: 'ฟรี' }, tone: 'success' as const } }
        : {},
    })))
  }

  override stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    return this.streamRoute(options, this.route(options.provider))
  }

  private async * streamRoute(options: GenerateOptions, route: AcpCliRoute): AsyncIterable<StreamChunk> {
    const { profile } = route
    let index = 0
    let block: OpenBlock | undefined
    let usage: { used: number; size: number } | undefined
    const events = new ChildEventQueue()
    const finishBlock = (): StreamChunk[] => {
      if (block === undefined) return []
      const finished: StreamChunk[] = [{
        type: 'block-end',
        index: block.index,
        block: block.type === 'text'
          ? { type: 'text', text: block.text }
          : { type: 'reasoning', text: block.text },
      }]
      block = undefined
      return finished
    }

    const consumer = new AbortController()
    const upstream = options.signal === undefined
      ? consumer.signal
      : AbortSignal.any([options.signal, consumer.signal])
    using watchdog = idleWatchdog(upstream, this.options.streamIdleTimeoutMs, 'LLM_STREAM_IDLE_TIMEOUT')

    // The child borrows this harness's tools over a localhost MCP endpoint; the
    // bridge lives exactly as long as the call, and its token keeps other local
    // processes from calling the tools.
    const bridge = await startHarnessMcpBridge(
      options.tools ?? [],
      this.options.executeTool,
      watchdog.signal,
      randomUUID(),
    )
    const run = runAcpPrompt({
      profile,
      spawn: this.options.spawn,
      prompt: promptContent(options),
      signal: watchdog.signal,
      onEvent: (event) => { events.push(event) },
      mcpServers: [bridge.server],
      ...options.model === '' ? {} : { model: options.model },
    })
    run.then(() => { events.close() }, (error: unknown) => { events.fail(error) })

    try {
      while (true) {
        const next = await watchdog.next(events)
        if (next.done) break
        const event = next.value
        switch (event.type) {
          case 'message':
          case 'thought': {
            const type = event.type === 'message' ? 'text' : 'reasoning'
            if (block !== undefined && block.type !== type) {
              for (const chunk of finishBlock()) yield chunk
            }
            if (block === undefined) {
              block = { index, type, text: '' }
              yield { type: 'block-start', index, blockType: type }
              index += 1
            }
            block.text += event.text
            yield type === 'text'
              ? { type: 'text-delta', index: block.index, text: event.text }
              : { type: 'reasoning-delta', index: block.index, text: event.text }
            continue
          }
          case 'tool-call': {
            for (const chunk of finishBlock()) yield chunk
            const id = brandString<ToolCallId>(event.id)
            const args = event.arguments ?? '{}'
            yield { type: 'block-start', index, blockType: 'tool-call' }
            yield { type: 'tool-call-delta', index, id, name: event.title, argumentsDelta: args }
            yield {
              type: 'block-end',
              index,
              block: { type: 'tool-call', id, name: event.title, arguments: args },
            }
            index += 1
            continue
          }
          case 'usage':
            usage = { used: event.used, size: event.size }
            continue
          case 'permission':
            continue
        }
      }
      const result = await run
      this.options.onSession?.(options.provider, result.session.models)
      for (const chunk of finishBlock()) yield chunk
      if (usage !== undefined) {
        yield { type: 'usage', usage: { inputTokens: usage.used, outputTokens: 0, totalTokens: usage.used } }
      }
      yield { type: 'finish', reason: finishReason(result.stopReason) }
    } catch (error: unknown) {
      if (timeoutOf(watchdog.signal, 'LLM_STREAM_IDLE_TIMEOUT') !== undefined) {
        throw new LlmError(
          `ACP CLI stream idle timeout after ${this.options.streamIdleTimeoutMs}ms`,
          'TIMEOUT',
          { cause: error },
        )
      }
      if (options.signal?.aborted) {
        throw new LlmError('ACP CLI request aborted by caller', 'ABORTED', { cause: error })
      }
      if (error instanceof LlmError) throw error
      throw new LlmError(
        `ACP CLI call failed: ${error instanceof Error ? error.message : String(error)}`,
        'SERVER',
        { cause: error },
      )
    } finally {
      consumer.abort('ACP CLI stream consumer stopped')
      await bridge.dispose()
    }
  }
}

/** Minimal single-consumer queue bridging child events into the generator. */
class ChildEventQueue implements AsyncIterator<AcpChildEvent> {
  private readonly values: AcpChildEvent[] = []
  private readonly waiters: {
    resolve: (value: IteratorResult<AcpChildEvent>) => void
    reject: (error: unknown) => void
  }[] = []
  private failure: unknown
  private closed = false

  push(value: AcpChildEvent): void {
    const waiter = this.waiters.shift()
    if (waiter !== undefined) waiter.resolve({ done: false, value })
    else this.values.push(value)
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    for (const waiter of this.waiters.splice(0)) waiter.resolve({ done: true, value: undefined })
  }

  fail(error: unknown): void {
    if (this.closed) return
    this.failure = error
    this.closed = true
    for (const waiter of this.waiters.splice(0)) waiter.reject(error)
  }

  next(): Promise<IteratorResult<AcpChildEvent>> {
    const value = this.values.shift()
    if (value !== undefined) return Promise.resolve({ done: false, value })
    if (this.failure !== undefined) {
      const failure: unknown = this.failure
      return Promise.reject(failure instanceof Error ? failure : new Error(JSON.stringify(failure)))
    }
    if (this.closed) return Promise.resolve({ done: true, value: undefined })
    return new Promise((resolve, reject) => { this.waiters.push({ resolve, reject }) })
  }
}

/**
 * Tool declarations as the child sees them through the MCP bridge.
 * @param tools - harness tool schemas.
 * @returns one entry per tool with its JSON schema parameters.
 */
export function mcpToolList(
  tools: readonly ToolSchema[],
): { name: string; description: string; inputSchema: Record<string, unknown> }[] {
  return tools.map(tool => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.parameters,
  }))
}
