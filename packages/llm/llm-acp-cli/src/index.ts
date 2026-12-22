/**
 * ACP CLI adapter plugin: one provider route per local CLI agent, driven over
 * Agent Client Protocol as a hidden subprocess. The route's models are read
 * from the child's own session catalog at first use, so the model picker lists
 * exactly what the installed CLI offers, free-tier entries included. Harness
 * tools reach the child through an in-process MCP bridge, so the CLI uses this
 * harness's tools, permissions, and cancellation.
 *
 * ```yaml
 * - id: llm-acp-cli
 *   name: '@nexcorecode/harness-llm-acp-cli'
 *   config:
 *     providers:
 *       opencode-cli:
 *         displayName: OpenCode (local CLI)
 * ```
 *
 * @module @nexcorecode/harness-llm-acp-cli
 */

import { randomUUID } from 'node:crypto'
import type { Context } from '@nexcorecode/cordis'
import type {} from '@nexcorecode/harness-subprocess'
import type {} from '@nexcorecode/harness-tools'
import type { LlmConfigurableProvider } from '@nexcorecode/harness-llm'
import type { ToolCallId } from '@nexcorecode/harness-llm'
import { brandString } from '@nexcorecode/harness-brand'
import { AcpCliAdapter } from './adapter.ts'
import type { AcpCliRoute } from './adapter.ts'
import { runAcpPrompt } from './child.ts'
import type { AcpChildModel } from './child.ts'
import { Config, resolveProfile } from './config.ts'
import type { ResolvedAcpCliProviderProfile } from './config.ts'

export { AcpCliAdapter, finishReason, mcpToolList, promptContent } from './adapter.ts'
export type { AcpCliAdapterOptions, AcpCliRoute } from './adapter.ts'
export { sessionModels } from './child.ts'
export type { AcpChildEvent, AcpChildModel, AcpChildSession } from './child.ts'
export { Config, DEFAULT_ARGS, DEFAULT_COMMAND } from './config.ts'
export type { AcpCliProviderProfile, AcpPermissionPolicy } from './config.ts'
export { startHarnessMcpBridge } from './mcp-bridge.ts'
export type { HarnessMcpBridge } from './mcp-bridge.ts'

export const name = 'llm-acp-cli'
export const inject = ['llm', 'subprocess']

/** Default idle bound on one CLI stream, in milliseconds. */
const STREAM_IDLE_TIMEOUT_MS = 10 * 60 * 1000

/** Extract the visible text of one harness tool result. */
function toolResultText(content: readonly { type: string; text?: string }[]): string {
  return content
    .filter(block => block.type === 'text')
    .map(block => block.text ?? '')
    .join('')
}

/** Register one ACP CLI adapter for every configured provider route. */
export function apply(ctx: Context, config: Config): void {
  const resolved = new Map<string, ResolvedAcpCliProviderProfile>()
  for (const [provider, raw] of Object.entries(config.providers ?? {})) {
    resolved.set(provider, resolveProfile(provider, raw))
  }
  // The model catalogs fill on first use: a route registered before its child
  // ever ran still lists nothing until one handshake reports what it offers.
  const catalogs = new Map<string, ReadonlyMap<string, AcpChildModel>>()
  const routes = (): ReadonlyMap<string, AcpCliRoute> => new Map([...resolved].map(([provider, profile]) => [
    provider,
    { profile, models: catalogs.get(provider) ?? new Map() },
  ]))
  const updateCatalog = (provider: string, models: readonly AcpChildModel[]): void => {
    catalogs.set(provider, new Map(models.map(model => [model.id, model])))
    ctx.emit('llm/models-updated', provider as never)
  }
  const adapter = new AcpCliAdapter({
    routes,
    spawn: spec => ctx.subprocess.spawn(spec),
    streamIdleTimeoutMs: STREAM_IDLE_TIMEOUT_MS,
    onSession: (provider, models) => { updateCatalog(provider, models) },
    executeTool: async (toolName, argumentsJson, signal) => {
      // The tools service is optional at mount: a deployment that never
      // declares tools needs no executor, and one that does has it here.
      const tools = ctx.get('tools')
      if (tools === undefined) {
        throw new Error(`ACP CLI child called ${toolName}, but this harness mounts no tool executor`)
      }
      const batch = await tools.execute({
        calls: [{
          type: 'tool-call',
          id: brandString<ToolCallId>(`acp-cli-${randomUUID()}`),
          name: toolName,
          arguments: argumentsJson,
        }],
        signal,
      })
      const outcome = batch.results[0]
      if (outcome === undefined) throw new Error(`the tool executor settled without a ${toolName} result`)
      return toolResultText(outcome.result.content)
    },
  })
  // Register synchronously, like any other adapter mount: the routes are live
  // from the moment apply returns, and the effect only owns their disposal.
  const registration = ctx.llm.registerAdapter([...resolved.keys()], adapter)
  ctx.effect(() => () => { registration() }, 'llm-acp-cli.register')
  const settingsNs = 'llm-acp-cli'
  const directory: LlmConfigurableProvider[] = [...resolved.values()].map(profile => ({
    provider: profile.provider,
    displayName: profile.displayName,
    settingsNs,
    settingsPath: ['providers', profile.provider],
    declared: true,
  }))
  const directoryHandle = ctx.llm.registerConfigurableProviders(directory)
  ctx.effect(() => () => { directoryHandle() }, 'llm-acp-cli.directory')
  ctx.llm.registerModelDiscovery(settingsNs, async (request) => {
    const provider = request.provider
    if (provider === undefined) return []
    const profile = resolved.get(provider)
    if (profile === undefined) return []
    const result = await runAcpPrompt({
      profile,
      spawn: spec => ctx.subprocess.spawn(spec),
      prompt: [],
      onEvent: () => {},
    })
    updateCatalog(provider, result.session.models)
    return result.session.models.map(model => ({ id: model.id, name: model.name }))
  })
}
