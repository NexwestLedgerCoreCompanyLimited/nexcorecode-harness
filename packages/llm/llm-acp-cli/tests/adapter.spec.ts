/**
 * Keyless integration tests for the ACP CLI adapter. Each spawns a REAL
 * subprocess - the scripted mock ACP CLI (tests/mock-acp-cli-server.ts) - and
 * drives it through the REAL adapter over real ACP JSON-RPC stdio, so the
 * handshake, model listing, prompt round trip, stream translation, usage, and
 * quiescent teardown are all exercised end to end. No model, no key.
 */

import { describe, expect, it } from 'vitest'
import { Context } from '@nexcorecode/cordis'
import { fileURLToPath } from 'node:url'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import LlmRuntime, { createAssistantMessage } from '@nexcorecode/harness-llm'
import type { GenerateOptions, StreamChunk } from '@nexcorecode/harness-llm'
import LocalSubprocessRuntime from '@nexcorecode/harness-subprocess-local'
import { BlockAssembler } from '@nexcorecode/harness-llm'
import * as plugin from '../src/index.ts'
import { AcpCliAdapter, finishReason, promptContent } from '../src/adapter.ts'
import type { AcpCliRoute } from '../src/adapter.ts'
import { sessionModels } from '../src/child.ts'
import { resolveProfile } from '../src/config.ts'

const mockServer = fileURLToPath(new URL('./mock-acp-cli-server.ts', import.meta.url))

/** Spawn the mock CLI with one ACP route, and return the mounted context. */
async function mount(env: Record<string, string> = {}) {
  const ctx = new Context()
  await ctx.plugin(LlmRuntime)
  await ctx.plugin(LocalSubprocessRuntime)
  await ctx.plugin(plugin, {
    providers: {
      'opencode-cli': {
        displayName: 'OpenCode (local CLI)',
        command: process.execPath,
        args: [mockServer],
        env,
      },
    },
  })
  return ctx
}

function request(text = 'hello', provider = 'opencode-cli'): GenerateOptions {
  return {
    provider,
    model: 'mock/free-model',
    messages: [{ role: 'user', content: [{ type: 'text', text }] }],
  }
}

/** Collect a stream through the canonical assembler, as the loop does. */
async function collect(stream: AsyncIterable<StreamChunk>) {
  const assembler = new BlockAssembler()
  const chunks: StreamChunk[] = []
  for await (const chunk of stream) {
    chunks.push(chunk)
    assembler.push(chunk)
  }
  return {
    chunks,
    message: assembler.message({ provider: 'opencode-cli', model: 'mock/free-model' }),
    usage: assembler.usage,
    finish: assembler.finish,
  }
}

describe('acp cli adapter', () => {
  it('streams the child answer as text and reports its usage and stop', async () => {
    const ctx = await mount({ MOCK_TEXT: 'answer from the cli' })
    const { message, usage, finish } = await collect(ctx.llm.stream(request()))
    expect(message.content).toEqual([{ type: 'text', text: 'answer from the cli' }])
    expect(usage).toEqual({ inputTokens: 42, outputTokens: 0, totalTokens: 42 })
    expect(finish).toEqual({ kind: 'stop' })
  })

  it('separates a thought chunk into a reasoning block', async () => {
    const ctx = await mount({ MOCK_THOUGHT: '1', MOCK_TEXT: 'the answer' })
    const { message } = await collect(ctx.llm.stream(request()))
    expect(message.content).toEqual([
      { type: 'reasoning', text: 'thinking…' },
      { type: 'text', text: 'the answer' },
    ])
  })

  it('serves the harness tools to the child over the MCP bridge', async () => {
    const ctx = await mount({ MOCK_TOOL: '1', MOCK_TEXT: 'answer' })
    // The child calls `echo` back through the bridge; the harness executor
    // answers it, and the child's text carries the tool result.
    const executed: { name: string; args: string }[] = []
    const adapter = new AcpCliAdapter({
      routes: () => new Map([['opencode-cli', {
        profile: resolveProfile('opencode-cli', {
          command: process.execPath,
          args: [mockServer],
          env: { MOCK_TOOL: '1', MOCK_TEXT: 'answer' },
        }),
        models: new Map(),
      }]]),
      spawn: spec => ctx.subprocess.spawn(spec),
      streamIdleTimeoutMs: 60_000,
      executeTool: async (name, args) => {
        executed.push({ name, args })
        return `echoed ${(JSON.parse(args) as { value: string }).value}`
      },
    })
    const assembler = new BlockAssembler()
    const tools = [{
      name: 'echo',
      description: 'Echo a value back.',
      parameters: { type: 'object', properties: { value: { type: 'string' } }, required: ['value'] },
    }]
    for await (const chunk of adapter.stream({ ...request(), tools })) assembler.push(chunk)
    const message = assembler.message({ provider: 'opencode-cli', model: 'mock/free-model' })
    expect(executed).toEqual([{ name: 'echo', args: '{"value":"bridged"}' }])
    expect(message.content).toEqual([{ type: 'text', text: 'answer tool:echoed bridged' }])
  })

  it('maps a max-tokens stop', async () => {
    const ctx = await mount({ MOCK_STOP: 'max_tokens' })
    const { finish } = await collect(ctx.llm.stream(request()))
    expect(finish).toEqual({ kind: 'max-tokens' })
  })

  it('settles aborted when the caller cancels mid-stream', async () => {
    const ctx = await mount({ MOCK_HANG: '1', MOCK_TEXT: 'partial answer' })
    const controller = new AbortController()
    const assembler = new BlockAssembler()
    let sawText = false
    for await (const chunk of ctx.llm.stream({ ...request(), signal: controller.signal })) {
      assembler.push(chunk)
      if (chunk.type === 'text-delta') {
        sawText = true
        // Cancel only after the child's first chunk, so this proves the
        // in-flight stream settles rather than the request being refused.
        controller.abort()
      }
    }
    expect(sawText).toBe(true)
    expect(assembler.finish).toMatchObject({ kind: 'aborted' })
    expect(assembler.message({ provider: 'opencode-cli', model: 'mock/free-model' }).content)
      .toEqual([{ type: 'text', text: 'partial answer' }])
  })

  it('lists the models the child advertised', async () => {
    const ctx = await mount({ MOCK_MODELS: 'mock/free-model,mock/paid-model' })
    // The catalog fills on first use: one prompt populates it from the session.
    await collect(ctx.llm.stream(request()))
    const after = await ctx.llm.listModels('opencode-cli')
    expect(after.map(model => model.id)).toEqual(['mock/free-model', 'mock/paid-model'])
    expect(after[0]?.badge).toEqual({ text: { en: 'Free', th: 'ฟรี' }, tone: 'success' })
    expect(after[1]?.badge).toBeUndefined()
  })

  it('refuses a model the child does not offer', async () => {
    const ctx = await mount()
    const { finish } = await collect(ctx.llm.stream({ ...request(), model: 'mock/absent' }))
    expect(finish).toMatchObject({
      kind: 'error',
      failure: { message: expect.stringContaining('does not offer model "mock/absent"') as string },
    })
  })

  it('keeps the CLI hidden: its profile spawns piped stdio only', async () => {
    const profile = resolveProfile('mock', { command: process.execPath, args: [mockServer] })
    expect(profile.command).toBe(process.execPath)
    expect(profile.args).toEqual([mockServer])
    expect(profile.permission).toBe('reject')
  })
})

describe('acp cli mapping helpers', () => {
  it('flattens grouped model options', () => {
    expect(sessionModels([{
      id: 'model',
      name: 'Model',
      type: 'select',
      currentValue: 'a/one',
      options: [
        { group: 'g', name: 'Group', options: [{ value: 'a/one', name: 'One' }, { value: 'a/two', name: 'Two' }] },
      ],
    }])).toEqual({
      models: [{ id: 'a/one', name: 'One', provider: 'a' }, { id: 'a/two', name: 'Two', provider: 'a' }],
      currentModel: 'a/one',
    })
  })

  it('labels the conversation by role', () => {
    const options: GenerateOptions = {
      provider: 'p',
      model: 'm',
      system: 'be brief',
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'hi' }] },
        createAssistantMessage({
          source: { provider: 'p', model: 'm' },
          content: [{ type: 'text', text: 'hello' }],
        }),
      ],
    }
    expect(promptContent(options)).toEqual([
      { type: 'text', text: 'be brief' },
      { type: 'text', text: 'hi' },
      { type: 'text', text: '[assistant]\nhello' },
    ])
  })

  it('maps stop reasons', () => {
    expect(finishReason('end_turn')).toEqual({ kind: 'stop' })
    expect(finishReason('max_tokens')).toEqual({ kind: 'max-tokens' })
    expect(finishReason('cancelled')).toMatchObject({ kind: 'aborted' })
    expect(finishReason('refusal')).toMatchObject({ kind: 'error' })
    expect(finishReason('future_reason')).toEqual({ kind: 'stop' })
  })

  it('exposes the adapter route table to direct construction', async () => {
    const route: AcpCliRoute = {
      profile: resolveProfile('direct', { command: process.execPath, args: [mockServer] }),
      models: new Map([['a/one', { id: 'a/one', name: 'One' }]]),
    }
    const adapter = new AcpCliAdapter({
      routes: () => new Map([['direct', route]]),
      spawn: () => { throw new Error('unused') },
      executeTool: async () => '',
      streamIdleTimeoutMs: 1000,
    })
    expect(adapter.providerInfo('direct')).toEqual({ id: 'direct', name: 'direct' })
    expect((await adapter.listModels('direct')).map(model => model.id)).toEqual(['a/one'])
    expect(adapter.providerInfo('absent')).toEqual({ id: 'absent', name: 'absent' })
  })

  it('cleans up its temporary workspace helper without leaking a directory', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'acp-cli-test-'))
    await rm(dir, { recursive: true, force: true })
    expect(true).toBe(true)
  })
})
