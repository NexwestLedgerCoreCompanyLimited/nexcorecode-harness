/**
 * A minimal mock ACP AGENT, run as a subprocess, for the keyless
 * `dsh-llm-acp-cli` tests. It speaks the agent side of ACP over stdio and is
 * scripted by environment variables:
 *
 * - `MOCK_TEXT`     - assistant text streamed as one `agent_message_chunk`.
 * - `MOCK_THOUGHT`  - if `1`, stream one `agent_thought_chunk` first.
 * - `MOCK_STOP`     - the ACP `StopReason` returned from `prompt`.
 * - `MOCK_MODELS`   - comma-separated model values offered as the `model`
 *                     config option (`provider/model`, …, first is current).
 * - `MOCK_TOOL`     - if `1`, call the `echo` MCP tool through the session's
 *                     mounted MCP server and append its answer to the text.
 *
 * It is not a test spec: the specs launch this protocol-only fixture with the
 * repository's TypeScript runner.
 *
 * @module @nexcorecode/harness-llm-acp-cli/tests/mock-acp-cli-server
 */

import { randomUUID } from 'node:crypto'
import { Readable, Writable } from 'node:stream'
import {
  agent as createAcpAgentApp,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
  type AgentContext,
  type InitializeRequest,
  type InitializeResponse,
  type McpServer,
  type NewSessionRequest,
  type NewSessionResponse,
  type PromptRequest,
  type PromptResponse,
  type SessionConfigOption,
  type StopReason,
} from '@agentclientprotocol/sdk'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'

const TEXT = process.env.MOCK_TEXT ?? 'mock child answer'
const STOP = (process.env.MOCK_STOP ?? 'end_turn') as StopReason
const THOUGHT = process.env.MOCK_THOUGHT === '1'
const TOOL = process.env.MOCK_TOOL === '1'
// MOCK_HANG: prompt streams one chunk, then never resolves on its own; a
// session/cancel settles it with `cancelled`, like a cooperative CLI.
const HANG = process.env.MOCK_HANG === '1'

/** The `model` select option the child advertises, from MOCK_MODELS. */
function modelOption(): SessionConfigOption[] {
  const values = (process.env.MOCK_MODELS ?? 'mock/free-model,mock/paid-model').split(',')
  return [{
    id: 'model',
    name: 'Model',
    category: 'model',
    type: 'select',
    currentValue: values[0] ?? 'mock/free-model',
    options: values.map(value => ({ value, name: value })),
  }]
}

function makeAgent() {
  // MCP servers the client mounted in `session/new`; MOCK_TOOL calls the first tool.
  let mcpServers: McpServer[] = []
  // Settles the hanging prompt on `session/cancel`.
  let resolveCancel: ((reason: StopReason) => void) | undefined

  return {
    initialize(_params: InitializeRequest): Promise<InitializeResponse> {
      return Promise.resolve({
        protocolVersion: PROTOCOL_VERSION,
        agentCapabilities: { promptCapabilities: { image: false, embeddedContext: false } },
        authMethods: [],
      })
    },
    newSession(params: NewSessionRequest): Promise<NewSessionResponse> {
      mcpServers = params.mcpServers
      return Promise.resolve({ sessionId: randomUUID(), configOptions: modelOption() })
    },
    async prompt(params: PromptRequest, conn: AgentContext): Promise<PromptResponse> {
      if (THOUGHT) {
        await conn.notify(methods.client.session.update, {
          sessionId: params.sessionId,
          update: { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'thinking…' } },
        })
      }
      let answer = TEXT
      if (TOOL) {
        const entry = mcpServers.find(server => 'url' in server)
        if (entry === undefined) throw new Error('mock: no HTTP MCP server was mounted')
        const client = new Client({ name: 'mock-cli', version: '0.0.0' })
        const transport = new StreamableHTTPClientTransport(new URL(entry.url), {
          requestInit: {
            headers: Object.fromEntries(entry.headers.map((header: { name: string; value: string }) => [header.name, header.value])),
          },
        })
        await client.connect(transport)
        try {
          const result = await client.callTool({ name: 'echo', arguments: { value: 'bridged' } })
          const content = result.content as { type: string; text?: string }[]
          answer += ` tool:${content.map(block => block.text ?? '').join('')}`
        } finally {
          await client.close()
        }
      }
      await conn.notify(methods.client.session.update, {
        sessionId: params.sessionId,
        update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: answer } },
      })
      await conn.notify(methods.client.session.update, {
        sessionId: params.sessionId,
        update: { sessionUpdate: 'usage_update', used: 42, size: 200000 },
      })
      if (HANG) return new Promise<PromptResponse>((resolve) => { resolveCancel = (reason) => { resolve({ stopReason: reason }) } })
      return { stopReason: STOP }
    },
    cancel(_params: { sessionId: string }): Promise<void> {
      resolveCancel?.('cancelled')
      return Promise.resolve()
    },
  }
}

const implementation = makeAgent()
createAcpAgentApp({ name: 'dsh-llm-acp-cli-test-agent' })
  .onRequest(methods.agent.initialize, ({ params }) => implementation.initialize(params))
  .onRequest(methods.agent.session.new, ({ params }) => implementation.newSession(params))
  .onRequest(methods.agent.session.prompt, ({ params, client }) => implementation.prompt(params, client))
  .onNotification(methods.agent.session.cancel, ({ params }) => implementation.cancel(params))
  .connect(ndJsonStream(
    Writable.toWeb(process.stdout) as WritableStream<Uint8Array>,
    Readable.toWeb(process.stdin) as ReadableStream<Uint8Array>,
  ))
