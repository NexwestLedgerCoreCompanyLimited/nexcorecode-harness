---
description: "The ACP-backed local-CLI adapter for users and maintainers driving an installed CLI agent as a hidden model provider, free-tier models included."
kind: "package-reference"
---

# @nexcorecode/harness-llm-acp-cli

English | [中文](README.zh.md)

## Summary

`@nexcorecode/harness-llm-acp-cli` drives a locally installed CLI agent as a hidden LLM provider. It speaks Agent Client Protocol to the CLI over stdio, sends the conversation as one prompt, and translates the child's session updates into harness stream chunks. The models the CLI offers - free-tier entries included - appear in the model picker, while the CLI process never reaches the user's terminal. Tool requests from the child run on this harness's tool executor through a per-call localhost MCP endpoint, keeping permissions, timeouts, and cancellation the harness's. The package mounts dormant and activates when a settings section names a CLI command.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## Use this package

Mount this plugin when a composition should borrow a local CLI agent's models - typically because the CLI's account already reaches models this deployment has no API key for. Each key of `providers` is a provider route name a request selects with `GenerateOptions.provider`.

```yaml
- id: llm-acp-cli
  name: '@nexcorecode/harness-llm-acp-cli'
  config:
    providers:
      opencode-cli:
        displayName: OpenCode (local CLI)
        # command and args default to `opencode acp`
        # model: opencode/deepseek-v4.1-flash-free
        permission: reject   # or allow, to auto-approve the child's prompts
        env: {}              # extra child environment on top of the scrubbed parent env
```

### Requirements

- The CLI installed on the same machine, serving ACP (for OpenCode: `opencode acp`).
- A signed-in CLI account; the adapter never handles the CLI's own credentials.

### Configure one route

`displayName` labels the provider in selectors. `command` and `args` default to `opencode acp`. `model` pins the model the child session starts with, matched against the session's `model` config option values (`provider/model`); an unknown pin fails the call instead of silently using another model. `permission` answers the child's permission prompts - `reject` (default) declines every one, `allow` selects the first allow option - because no prompt reaches a human. `env` adds child environment entries on top of the subprocess seam's credential-scrubbed parent environment. `cwd`, when absent, is the launching process's directory.

<a id="understand-the-implementation"></a>
## Understand the implementation

Each model call spawns the CLI through the subprocess seam with piped protocol streams, its diagnostics on the harness's stderr. The call runs ACP `initialize`, `session/new` (mounting the MCP bridge), an optional `session/set_config_option` for the model pin, and `session/prompt`. Session updates map onto harness chunks: message chunks to text deltas, thought chunks to reasoning deltas, tool-call updates to tool-call blocks, and usage updates to the usage chunk before the terminal finish.

Teardown follows a ladder: stdin EOF gives the child a window to flush, then the seam's terminate escalation (SIGTERM, a grace period, SIGKILL) proves the whole managed process range exited. A caller abort sends `session/cancel` and tears the child down.

The model catalog is read from the child's first session and cached per route; later calls refresh it. Zero-priced or `free`-named entries carry a `Free` badge in selectors. A deployment that mounts no tool executor still serves prompts; a tool call then fails with a clear message.

<a id="further-exploration"></a>
## Further Exploration

- [Agent Client Protocol](https://agentclientprotocol.com) - the protocol this adapter speaks.
- [`@nexcorecode/harness-llm`](../llm/README.md) - the seam this adapter implements.
- [`@nexcorecode/harness-subprocess`](../../subprocess/subprocess/README.md) - the spawn seam that owns the child's lifetime.
- [`@nexcorecode/harness-subagent-acp`](../../subagent/subagent-acp/README.md) - the in-repo ACP client precedent for out-of-process agents.

<a id="model-experience"></a>
## Model Experience

### Provider request through a CLI child

#### What the model sees

The child receives the conversation rendered as one ACP prompt: the system text first, then each message labelled by role (`[assistant]`, `[tool]`, ...), with tool results folded in as text the child can read. The child's own system prompt, tools, and context management stay its own; this adapter does not rewrite them. Text and reasoning come back as separate blocks, and tool calls stream as raw JSON argument strings.

#### Token effect

The child owns its context window and compaction, so the harness's token accounting sees only what the child reports: a `usage_update` becomes the usage chunk as context occupancy (`used`), with no billable prompt/completion split. Requests to the child carry no harness attribution headers because no HTTP request leaves this process for the model call.

#### KV Cache effect

Each call starts a fresh CLI child, so nothing is reused across calls: the child's own prompt cache is whatever it builds inside one session, and the harness keeps no cached prefix between model calls. Within a call, the prompt is a single stable prefix sent once.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Text in, text out: images and files are not forwarded to the CLI.
- The child owns its own context window and compaction; the harness sees the final stream, not the child's internal steps.
- Token usage is context occupancy from `usage_update`, not billable prompt/completion counts.
- The MCP bridge listens on localhost for one call, guarded by a per-call bearer token; it does not cross into another process's calls.
- Streaming maps the child's updates as they arrive; a future ACP update type is consumed but not surfaced until mapped.

### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

This Dev Note is non-authoritative working context: undecided directions and notes for maintainers. Shipped behavior and accepted rationale live in the sections above, the package code, and the linked Agent Notes.

- The model list comes from the child's `model` config option, flattened from groups. Naming a model is a `session/set_config_option` request, so the child's refusal surfaces as an ACP error rather than a silent fallback.
- The MCP bridge is a localhost Streamable HTTP endpoint (the low-level MCP `Server` for a dynamic tool list) because ACP's stdio MCP entries spawn a separate process, while a same-process server shares the enclosing call's cancellation and tool executor.
- Verified against the real `opencode acp` CLI (2.6.4): a free-tier model answered through this adapter with `stopReason: end_turn`, and reasoning chunks separated from the answer.

</details>

<a id="dev-note"></a>
