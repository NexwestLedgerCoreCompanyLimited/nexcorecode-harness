/**
 * In-process MCP server exposing this harness's tools to one CLI child over a
 * localhost Streamable HTTP endpoint. The child mounts it as an ordinary MCP
 * server in its `session/new`; every `tools/call` is dispatched to the
 * harness's own executor with the enclosing model call's cancellation, so the
 * CLI agent works with this harness's tools instead of its own.
 *
 * @module @nexcorecode/harness-llm-acp-cli/mcp-bridge
 */

import { createServer } from 'node:http'
import type { Server as HttpServer } from 'node:http'
import { Server } from '@modelcontextprotocol/server'
import type { CallToolResult } from '@modelcontextprotocol/server'
import { NodeStreamableHTTPServerTransport, localhostHostValidation } from '@modelcontextprotocol/node'
import type { ToolSchema } from '@nexcorecode/harness-llm'

/** One MCP server serving the harness's tools for a single model call. */
export interface HarnessMcpBridge {
  /** MCP server entry the child mounts, pointing at the localhost endpoint. */
  server: { name: string; type: 'http'; url: string; headers: { name: string; value: string }[] }
  /** Stop serving, close the socket, and release the MCP server. */
  dispose(): Promise<void>
}

/** Bearer token the child must present; the endpoint is otherwise unauthenticated. */
const BRIDGE_TOKEN_HEADER = 'authorization'

/** Text result the model reads back for one tool call. */
function textResult(value: string): CallToolResult {
  return { content: [{ type: 'text', text: value }] }
}

/** Error result the model reads back for one failed tool call. */
function failureResult(value: string): CallToolResult {
  return { isError: true, content: [{ type: 'text', text: value }] }
}

/**
 * Start one localhost MCP endpoint exposing `tools` and dispatching their
 * calls to `execute`.
 * @param tools - harness tool schemas visible for this call.
 * @param execute - executes one call, with the call's cancellation.
 * @param signal - cancellation of the enclosing model call.
 * @param token - bearer token the child presents.
 * @returns the bridge whose `server` entry the child mounts.
 */
export async function startHarnessMcpBridge(
  tools: readonly ToolSchema[],
  execute: (name: string, argumentsJson: string, signal: AbortSignal) => Promise<string>,
  signal: AbortSignal,
  token: string,
): Promise<HarnessMcpBridge> {
  // The low-level Server is the supported shape for a dynamic tool list: the
  // schemas are the step's own tools, not a fixed set registered at startup.
  // oxlint-disable-next-line typescript/no-deprecated -- low-level server for a dynamic tool list
  const server = new Server({ name: 'nexcorecode-harness-tools', version: '0.0.0' }, {
    capabilities: { tools: { listChanged: false } },
  })
  server.setRequestHandler('tools/list', () => ({
    tools: tools.map(tool => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.parameters as { type: 'object'; [key: string]: unknown },
    })),
  }))
  server.setRequestHandler('tools/call', async (request, extra) => {
    const { name, arguments: args = {} } = request.params
    const known = tools.some(tool => tool.name === name)
    if (!known) return failureResult(`unknown tool ${JSON.stringify(name)}`)
    try {
      const value = await execute(name, JSON.stringify(args), AbortSignal.any([signal, extra.mcpReq.signal]))
      return textResult(value)
    } catch (error: unknown) {
      return failureResult(error instanceof Error ? error.message : String(error))
    }
  })
  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined })
  await server.connect(transport)
  const validateHost = localhostHostValidation()
  const http: HttpServer = createServer((request, response) => {
    if (!validateHost(request, response)) return
    if (request.headers[BRIDGE_TOKEN_HEADER] !== `Bearer ${token}`) {
      response.writeHead(401).end()
      return
    }
    void transport.handleRequest(request, response)
  })
  await new Promise<void>((resolve, reject) => {
    http.once('error', reject)
    http.listen(0, '127.0.0.1', () => { resolve() })
  })
  const address = http.address()
  if (address === null || typeof address === 'string') {
    http.close()
    throw new Error('llm-acp-cli: the MCP bridge did not bind a TCP port')
  }
  const url = `http://127.0.0.1:${address.port}/mcp`
  return {
    server: {
      name: 'harness-tools',
      type: 'http',
      url,
      headers: [{ name: BRIDGE_TOKEN_HEADER, value: `Bearer ${token}` }],
    },
    async dispose() {
      await transport.close()
      await server.close()
      await new Promise<void>((resolve) => { http.close(() => { resolve() }) })
    },
  }
}
