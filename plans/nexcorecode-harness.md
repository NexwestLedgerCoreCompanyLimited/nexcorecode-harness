# NexCoreCode Harness: research and product plan

Status: proposal for owner review, 2026-12-08. Nothing in this plan is implemented. Items marked **Decision needed** wait for the owner.

This plan turns this fork of DeepSeek Harness into NexCoreCode Harness: an open-source, model-agnostic agent workbench whose capability comes from plugins that combine a native engine, skills and tools, funded by paid plugins and hosted services. It sits outside the repository's documentation tiers on purpose; decisions that reach the code get their own Agent Notes when implementation starts.

## Contents

1. [Goals, scope and acceptance criteria](#1-goals-scope-and-acceptance-criteria)
2. [Research method and sources](#2-research-method-and-sources)
3. [Claude app UX/UI catalogue](#3-claude-app-uxui-catalogue)
4. [Claude Code feature catalogue](#4-claude-code-feature-catalogue)
5. [Claude platform and the 2026 release timeline](#5-claude-platform-and-the-2026-release-timeline)
6. [Current state of this repository](#6-current-state-of-this-repository)
7. [Review of NexCoreCode-Engine-Artifacts](#7-review-of-nexcorecode-engine-artifacts)
8. [Feature parity matrix](#8-feature-parity-matrix)
9. [NexCore Pack: plugin architecture](#9-nexcore-pack-plugin-architecture)
10. [NexCore Artifacts: artifact system](#10-nexcore-artifacts-artifact-system)
11. [Model-agnostic provider layer](#11-model-agnostic-provider-layer)
12. [Open-core business model](#12-open-core-business-model)
13. [Rebrand plan](#13-rebrand-plan)
14. [Roadmap](#14-roadmap)
15. [Risks and open questions](#15-risks-and-open-questions)
16. [Sources](#16-sources)

## 1. Goals, scope and acceptance criteria

**Thesis.** What a user experiences as "model capability" in an agent product is the model multiplied by its harness. Claude's 2026 releases put most new user-visible capability into the harness: typed tools, skills, permission and sandbox policy, artifact runtimes, verification loops, memory and orchestration. A harness that moves deterministic work into native engines, constrains each step with typed tools and verifies every write lets cheaper or open-weight models finish work that otherwise needs a frontier model. This is a hypothesis; every Pack ships an eval suite and Phase 5 publishes cross-model measurements.

Goals:

- **G1 Parity where it matters.** Match the Claude app and Claude Code on the capabilities developers and small teams use daily (section 8).
- **G2 One plugin unit.** The NexCore Pack bundles engine, skills, tools, hooks, MCP servers, agents, UI and artifact types, and runs with any supported model (section 9).
- **G3 Artifacts.** Typed, versioned, sandboxed, shareable outputs built from Packs (section 10).
- **G4 Open-core revenue.** A free core whose new NexCoreCode code is source-available under the NexCoreCode License 1.1 while the code built on DeepSeek Harness stays MIT; paid Packs, hosted services and enterprise features (section 12).
- **G5 Safe rebrand.** A full rename with no broken users and no Session format change; upstream merges stay possible through a repeatable codemod (section 13).

Non-goals:

- Copying Anthropic code, text, UI assets, product names or branding. Claude is a capability reference; every NexCoreCode surface is an original design. Claude Code is proprietary software; only its public documentation was read.
- Training or hosting foundation models.
- A general consumer chat product. The target user builds things: developers, designers and small teams.

Acceptance criteria for Phases 0 and 1:

- **A1** The rebranded build passes `pnpm run build`, `pnpm run test`, `pnpm run doc-sync` and the snapshot suite, with no Session format change.
- **A2** One Pack with an engine, at least one skill and at least two typed tools installs from a signed index and passes its eval suite on three providers: a DeepSeek model, another hosted model through an OpenAI-compatible route, and a local open-weight model.
- **A3** A paid Pack without a valid entitlement refuses to load with an actionable error; the free core runs fully without an account.
- **A4** Every P0 and P1 row in section 8 has a passing test or a recorded manual check.

## 2. Research method and sources

Read on 2026-12-08:

- [claude.com/resources](https://claude.com/resources) and the [Claude changelog](https://claude.com/changelog): 14 pages, 240 entries from June to December 2026.
- Claude Code documentation from [code.claude.com/docs/llms.txt](https://code.claude.com/docs/llms.txt): 220 pages as Markdown, including desktop, plugins, hooks, mods, permission modes, artifacts, code mode, scheduled tasks, the tools reference (54 tools), the commands reference (127 commands) and the changelog (758 "Added" entries from July to December 2026, up to version 2.1.339).
- Claude Platform documentation from [platform.claude.com/llms.txt](https://platform.claude.com/llms.txt) and the [platform release notes](https://platform.claude.com/docs/en/release-notes/overview.md).
- The artifact tooling available in this session: artifact types, the page runtime capability list (runtime contract 0.2.109) and the publishing guide.
- Both repositories: this one at the `master` head of 2026-11-18 (release 0.2.2-rc.5 synced to `master`) and NexCoreCode-Engine-Artifacts at 454f8c2.
- Business references: [opencode](https://github.com/anomalyco/opencode), [OpenCode Go](https://opencode.ai/en/go), [OpenCode Console/Zen](https://opencode.ai/en/docs/zen), [OpenCode Enterprise](https://opencode.ai/en/docs/enterprise), [Obsidian pricing](https://obsidian.md/pricing), [Obsidian about](https://obsidian.md/about), ["100% user-supported"](https://stephango.com/vcware), [JetBrains Marketplace revenue share](https://plugins.jetbrains.com/docs/marketplace/revenue-sharing-and-fees.html), [Zed plans](https://zed.dev/docs/account/plans-and-pricing.md).

UI capture: the Claude desktop app could not be driven from the research environment, so the same interface was inspected read-only on claude.ai in the owner's browser (Pro plan, Thai locale). Desktop-only features come from the [desktop documentation](https://code.claude.com/docs/en/desktop.md). No setting was changed; one accidental model selection in the composer was reverted immediately. Chat titles, project names and other private content are left out.

Limits: features gated to Max, Ultra, Team or Enterprise plans were read from documentation, not observed. Claude ships one to two capabilities per day (section 5), so this catalogue is a snapshot. DeepSeek Harness status in section 8 comes from the package inventory and READMEs and is verified again in Phase 0.

## 3. Claude app UX/UI catalogue

The observed web interface has about 220 distinct user-facing controls in nine areas. A control is a button, menu item, toggle, tab, field or link with its own function; repeated list rows count once.

| Area | Route | Controls | What it does and how it works |
|---|---|---|---|
| Shell and navigation | every page | ~20 | Left sidebar with a two-mode switch (chat and Code), new session (Ctrl+Shift+O), search (Ctrl+K), Projects, Artifacts with "new from template", Scheduled tasks with "new task", Design, Plugins, pinned projects, recents with filter and grouping, collapse and resize. The account menu holds settings (Ctrl+Shift+,), usage, language, help, upgrade, app downloads, API key and sign-out. An incognito toggle sits at the top right. |
| Composer, model, effort and permission | /new | ~40 | Prompt box where "/" lists skills. The "+" menu adds files or images (Ctrl+U), a design system (manage or create), plugins (with a warning count when a connector needs sign-in), devices (connected computers), research mode and a memory toggle. Dictation with a language choice and a separate voice mode. Under the box: project picker, model picker and permission mode. The model picker shows four current models with a one-line purpose each, a credits badge and purchase link on the top model, an effort submenu with five levels (low, medium as recommended, high, very high, max with a "4x usage" warning) and "more models" with nine older models, one showing its removal date. Permission mode offers Manual (asks before tools or new sites) and Auto (acts and stops when a risk check flags something); a banner announces Auto as the default. A recent-artifacts strip and a connector promotion card sit below. |
| Plugins | /plugins | ~28 | One catalogue for connectors, skills and plugins: search; All / Connectors / Skills filter; an Add menu (upload a plugin, add a custom connector, create a plugin, create one with the assistant, add a marketplace); "your plugins" with sign-in-expired state and a reconnect button; discovery sections (most used, popular workflows, trending, new) and 20 categories; a call to publish to the directory. The detail page has Overview and Files tabs, component lists (skills, hooks, commands, agents, MCP servers), example prompts with "try in chat", share and add buttons, and a trust panel: developer tier (verified), security scan result, a warning that the plugin can run code without asking, source repository, categories, department, version and date, license, listing date and related plugins. |
| Artifacts | /artifacts | ~32 | All / Yours / Shared tabs; search, filter, grid or list, new. The create row offers Docs, Slides, Sheets (beta), Design, Data and Whiteboard (beta); "+" opens a directory of interactive connectors, third-party tools rendered as apps inside the conversation. The viewer has a renamable title, an options menu (share, open the project chat, open in the desktop app, pin, add to folder, rename, duplicate, move, reload, details, delete), a chat button showing active sessions, presence avatars, comments and share. The share dialog invites people by email, lists people with roles, sets general access (private by default) and copies a link. |
| Design | /artifacts/design | ~10 | The gallery pattern filtered to design work. Create Slides, Design, Design system, Whiteboard, or "design in codebase", which hands off to the Code mode. A banner migrates projects from the former standalone design app. |
| Scheduled tasks | /scheduled-task | ~10 | Yours / Templates; new task or manual setup; six templates (daily brief, inbox triage, meeting prep, weekly recap, content ideas, topic tracking), each with a default schedule and an output preview. |
| Projects | /cowork/projects | ~40 | List with search, sort and pins. The new-project dialog asks for a name, a goal, context files or folders, and a beta "project coordinator" that splits large tasks into parallel threads. The project page shows the coordinator chat with quick actions, a Threads pane (search, filter, artifacts strip, live thread cards with a checklist and status chips such as "using your browser") and a Context pane (instructions, pinned items, files, remaining storage). Project settings: General (name, goal up to 8,000 characters, coordinator model, default thread model and effort, continue automatically after a usage reset, archive, delete); Memory (instructions up to 16,000 characters, an automatic MEMORY.md, memory files, a box to say what to remember or forget); Environments (cloud environment, attached repositories, access to the user's computer, folders usable without asking); Usage (artifact count, tokens split into input, output, cache write and cache read, per-thread share); Advanced (pause, restart, time-limited debug access). |
| Code mode | /code | ~12 | Its own sidebar (projects, artifacts, plugins, more). The composer selects an environment (cloud or local, saved environments), a repository, model and effort, and permission mode (Auto by default), and shows a weekly usage meter with its reset time. |
| Settings | modal | ~30 | Account, billing, usage; appearance (theme, fonts, conversation width, accessibility, code font); personalization; capabilities (artifacts, inline charts, file creation and code execution with network egress and allowed sites, design systems, voice language, style and speed, the browser extension, per-site browser permissions); notifications; privacy; health; plugins; Code. |

Desktop-only features documented for the Code tab: local sessions in chosen folders, an app preview pane with configurable preview servers, a built-in browser, a diff view with inline review, pull request status, terminal and file editor panes, view modes and shortcuts, computer use with per-app permissions, parallel sessions on git worktrees, side questions, a background task view, handoff to cloud sessions, sessions started from a phone, notifications when a session finishes, saved environments with variables, SSH environments, managed settings and device policies, themes (since 2026-11-13) and installing an artifact as a desktop app (beta since 2026-11-24).

UX patterns worth reproducing with original designs:

1. One catalogue for every extension type, with type labels and a trust panel on each detail page.
2. Progressive disclosure: a "+" menu for context and capabilities, and three small pickers (model, effort, permission) under the prompt.
3. State badges that lead to the fix, such as "sign-in expired" next to a reconnect button.
4. Private by default, with explicit sharing levels.
5. Templates as entry points for artifacts and scheduled tasks.
6. A coordinator with parallel threads, a visible checklist per thread, per-thread usage and per-project memory.
7. Visible long-running actions through status chips.
8. Cost transparency: effort levels with usage multipliers, a usage meter with reset time, token split including cache.

## 4. Claude Code feature catalogue

| Area | Capabilities documented in December 2026 |
|---|---|
| Surfaces | Terminal CLI, VS Code and JetBrains extensions, desktop app, web and mobile cloud sessions, Slack, GitHub review and PR automation, remote control from another device, deep links, Agent SDK for TypeScript and Python. |
| Tools (54) | Read, Write, Edit, Glob, Grep, Bash, PowerShell, NotebookEdit, LSP, WebFetch, WebSearch, Agent, SubagentStart, SubagentHandback, ListAgents, SendMessage, Task tools (create, get, list, output, stop, update), TodoWrite, Skill, ListSkills, SearchSkills, SuggestSkills, ListPlugins, SearchPlugins, SuggestPluginInstall, ToolSearch, Monitor, Workflow, REPL, Cron tools, ScheduleWakeup, RemoteTrigger, PushNotification, AskUserQuestion, plan mode and worktree tools, MCP resource tools, WaitForMcpServers, Artifact, SendUserFile, ReportFindings and others. |
| Commands (127) | Examples: /plan, /goal, /loop, /rewind, /fork, /btw (side question), /advisor, /fast, /effort, /model, /code-review, /ultrareview, /design, /design-sync, /artifacts, /ship, /steward, /skill-doctor, /plugin, /mcp, /hooks, /agents, /workflows, /schedule, /teleport, /remote-control. |
| Permissions and safety | Modes: default (ask), accept edits, plan, auto (a classifier checks each action; becoming the default from 2026-08-07), don't ask, bypass. Allow and deny rules, filesystem and network sandboxing (Chromium inside the Linux sandbox from 2026-10-20), network secrets (2026-10-14), file tools that refuse edits outside working directories (2026-10-30). |
| Plugins | A plugin manifest with user configuration and components: skills, legacy commands, agents, hooks, MCP servers including bundles, LSP servers, executables, themes and output styles, channels, monitors, workflows and mods, plus a per-plugin data directory and versioned dependencies. Marketplaces, plugin evals (2026-09-11), usage measurement and security scanning. |
| Hooks | 34 events covering setup, sessions, prompts, tools and tool batches, permissions, compaction, model switches, subagents, tasks, teammates, worktrees, file, directory and configuration changes, elicitation, notifications and stops. Five handler types: command, HTTP, MCP tool, prompt and agent. |
| Mods | In-process JavaScript or TypeScript (2026-10-01) that can draw panes and bands, rewrite events, add commands and tools and call models; from 2026-10-19 a mod can pass read-only calls and ask a person about the rest. |
| Context and memory | CLAUDE.md, AGENTS.md when no CLAUDE.md exists (2026-09-18), rule directories, automatic memory, compaction, idle summarization (2026-10-14 and 2026-10-30), checkpoints and rewind, output styles, status line. |
| Parallel work | Subagents (forked subagents inherit the conversation, 2026-08-13), agent teams, cross-session messaging, dynamic workflows, git worktrees, projects with a coordinator and threads (beta 2026-09-17). |
| Long-running work | Background tasks, Monitor, routines and scheduled tasks, cloud sessions (GA 2026-09-23), continuing instead of stopping at a permission prompt and while an MCP server runs a long job (2026-11-06), MCP tools that start background tasks (2026-11-24). |
| Artifacts | Session output published as a private page (since 2026-06-18), updated in place, shared, commented on (the agent can answer comments), connector calls at view time with the viewer's own account and consent, a downloads capability, templates (design canvas, documents), design-system sync from a repository. Pages run under a strict CSP: Google Fonts plus five CDN hosts, network calls only to the page's own origin, no backend, `.html`, `.htm` or `.md` only, at most 16 MiB. Admins can disable artifacts, connector calls and public sharing and set retention. |
| Models and cost | Per-session model and effort, fast mode, an advisor tool, a usage meter, Code Mode (JavaScript that calls tools and trims their output, 2026-11-12). |
| Administration | Managed settings, settings by group (2026-11-10), model allowlists with contracted prices (2026-08-25), effort caps (2026-09-09), organization MCP servers (2026-09-02), custom roles, compliance export, OpenTelemetry tracing (2026-10-14). |

## 5. Claude platform and the 2026 release timeline

Platform API capabilities: messages with tool use; an MCP connector; tool search with deferred loading; programmatic tool calling; strict tools and structured outputs; adding or changing tools mid-conversation without losing the prompt cache (2026-07-24 and 2026-09-22); compaction and context editing, with the application deciding when to summarize (2026-09-14); a memory tool; Files and Skills APIs (GA 2026-08-19); batch; citations; embeddings; fast mode; per-message effort; requests up to 128 MB (2026-10-28); API-selected fallback after a refusal (2026-07-24); OpenTelemetry tracing (2026-10-14); a Terraform provider (2026-12-03); computer-use and browser toolsets with the tool loop run by the SDKs (2026-10-07). Managed Agents run hosted or self-hosted with vaults, spend limits, allowed websites and dynamic workflows (2026-10-09). Agent Skills became an open standard under the Agentic AI Foundation on 2026-10-22.

Changelog volume per month: June 13, July 24, August 35, September 40, October 55, November 60, December 1–8 13.

| Date | Change | Relevance to NexCoreCode |
|---|---|---|
| 06-18 | Claude Code turns its work into shareable artifacts | Artifacts became an output of coding agents, not only of chat |
| 06-30 | Desktop app on Linux | Cross-platform desktop is expected |
| 07-07 | Agent work (Cowork) on web and mobile | Agent sessions leave the terminal |
| 07-10 | Memory becomes a set of editable entries | Memory the user can inspect and correct |
| 07-21 | Record a skill by demonstration | Skills authored without writing Markdown |
| 08-07 | Auto mode becoming the default | Risk-classifier permissions replace constant prompts |
| 08-19 | Computer use GA; Skills and Files APIs GA; standard artifacts in agent sessions | |
| 08-26 | Browser extension GA; the assistant gets its own browser | |
| 09-02 | Plugin sharing; organization-wide MCP servers | |
| 09-11 | `claude plugin eval` | Plugins measured before release |
| 09-16 | Chat and agent sessions merge; publishing to an organization library | |
| 09-17 | Skills and plugins follow the user into Claude Code; Code projects beta | One extension catalogue across surfaces |
| 09-18 | AGENTS.md support | The open convention wins |
| 09-23 | Marketplace; cloud sessions GA | |
| 09-25 | Plugin submission portal | |
| 10-01 | Mods | In-process extensions |
| 10-08 | Docs, Slides and Design GA; Dashboards and Motion beta | Artifact types sold as products |
| 10-15 | Code review GA with three levels | |
| 10-22 | Agent Skills moves to the Agentic AI Foundation | Skills are vendor-neutral |
| 11-10 | Sheets and Whiteboards beta; Dashboards GA as Data; interactive connectors open the whole tool | |
| 11-20 | Plugins, skills and connectors on one page; computer use for Team and Enterprise | |
| 11-23 | Ship (review and PR automation) beta | |
| 11-24 | Artifacts install as apps; MCP servers deliver skills; MCP background tasks; elicitation GA | |
| 12-01 | Design moves into the main app; plugin auto-connect GA | |

Reading: in Q4 2026 Claude shipped one to two capabilities per day, concentrated in extension packaging (plugins, skills, MCP), artifact types, autonomy with guardrails, and administration. NexCoreCode should not chase every item; it should own the open, model-agnostic version of the first three.

## 6. Current state of this repository

- **Name and license.** DeepSeek Harness ("dsh"), MIT, "Copyright (c) 2026 DeepSeek". [BRAND_GUIDELINES.md](../BRAND_GUIDELINES.md) states that "DeepSeek Harness" is a registered trademark of DeepSeek, forbids using the full name as a derivative project's name or implying endorsement, and allows "built on" or "compatible with" wording.
- **Architecture.** Everything is a Cordis plugin: services, typed events through declaration merging, reversible effects through `ctx.effect()`. Capability seams have Service Definition, Provider and Consumer roles. Profiles (web, headless, sdk, sdk-minimal, acp) are composed from bundles declared in `package.json` `dsh` fields and layered with `cordis.patch.yml`, a home patch and `--patch` overlays. The Session log is event-sourced and versioned; anything model-visible is logged ([architecture](../docs/architecture.md)).
- **Size.** 414 `package.json` files under `packages/` and `apps/`, 397 of them in the `@deepseek-ai` scope; TypeScript ESM on Node 24.9 or later with pnpm; a Python SDK; an Electron desktop app; a VitePress website; strict documentation, snapshot and coverage gates.
- **Brand footprint.** "DeepSeek Harness" appears 739 times in 313 files; the `@deepseek-ai/` scope appears about 41,000 times in about 6,700 files. The CLI binary is `dsh`, the home directory `~/.dsh` (`DSH_HOME`), the desktop cache identifier `com.deepseek.harness`, and the Python distributions `deepseek-harness-sdk` and `deepseek-harness-runtime-bin`.
- **Capabilities present.** Agent loop and session API; models through DeepSeek and `llm-pi-ai` routes (OpenAI-compatible gateways and self-hosted servers); shell, subprocess, terminal, SSH; a sandbox with read-only, workspace-write and full-access modes that fails closed with `SANDBOX_UNAVAILABLE`; filesystem, LSP, web search and fetch, browser use, computer use; skills (filesystem, office, skill tool); MCP client, manager, resources and accounts; subagents (spawn, fork, ACP, Codex, Claude Code, DSH SDK); teams; background jobs; JavaScript workflows (`agent()`, `parallel()`, `pipeline()`); plan mode, goals, schedules, todos; compaction, context and guards; runtime self-modification; JSONL and SQLite persistence with query and export; settings and credentials; commands, permission presets, approvals and questions; agent presets and personas; deliverables (`present`, changed-files and delivery cards); a plugin manager and a plugin market (JSON index format 1, npm and git sources, a Discover tab); Linear and Notion connectors; a JSON-RPC SDK; a GUI host and about 80 client UI packages.
- **Experimental and relevant.** Claude Code hook and mod bridges, Codex hooks, GitHub and GitLab forge integration, live share, webhooks, worktrees, computer use on macOS and Windows, voice input and speech-to-text, translation, plugin and creation recommendations, an inspector, session search, a timeline, a terminal panel, action cards and automatic review.

Assessment: the agent core and the extension architecture are already strong. Three structural gaps block the product: (1) a packaging unit that bundles engines, skills, tools and UI with trust and entitlement metadata; (2) an artifact runtime; (3) hosted services a business can charge for (sync, publish, cloud runs, team collaboration).

## 7. Review of NexCoreCode-Engine-Artifacts

Facts at 454f8c2: seven packages under the `@nexcorecode` scope (schema, core, tokens, lint, tools, mcp, evals); one Agent Skill (`nexcorecode-design`); about 76 test cases; CI and eval workflows; a specification and a phase-1 plan. Model adapters cover the OpenAI chat and Gemini generate wire formats over HTTP; live evals use an OpenCode Go key. The packages declare no license.

What it gets right, measured against how Claude's artifact types work:

- A typed document model (canvas, artboards, nodes) edited through operations, with fractional ordering, optimistic concurrency on `baseVersion` and inverse operations for undo. Claude's artifact publishing applies the same rule at file level: a new version names the live version it replaces and stale writes are rejected.
- `DESIGN.md` tokens plus a lint pass for raw colors, unknown tokens, AA contrast, bounds, empty text and missing image alt text: a design system with a verifier.
- Tools with typed input and output and an effect class (read, write, destructive, billable), which maps directly to permission policy.
- A forced-tool-use phase harness (brief, system, layout, compose, critique, handoff) with per-phase tool sets and exit conditions: the model-agnostic amplification mechanism in concrete form.
- An MCP server and an Agent Skill, so any MCP-capable agent can use the engine today.

Gaps before it becomes a NexCoreCode artifact type:

1. No renderer or page runtime, so there is nothing to view, share or comment on.
2. No artifact store for versions, history, comments and sharing.
3. No exporters (HTML, React and Tailwind, PNG, PDF, PPTX).
4. Its own HTTP adapters duplicate the harness provider layer; inside the harness the engine should call models through `llm-pi-ai`, keeping its adapters only for standalone MCP use.
5. Evals depend on one gateway key; providers should be pluggable and results recorded per model.
6. No license, which blocks both selling it and accepting contributions. The owner's licensing policy (section 12) applies: the NexCoreCode License for its code, or commercial terms if it ships only inside the paid Design Pack.
7. No harness bridge: a Cordis plugin that registers its tools, skill and renderer.

Recommended role: the engine of the paid Design Pack and the reference implementation of the Artifact Type SDK. Add a type manifest, a renderer package and a harness bridge package; keep the MCP server for use from other agents.

## 8. Feature parity matrix

Of the 50 capabilities, the harness has 15, has 23 in partial or experimental form, lacks 8, and needs 4 checked in Phase 0. Most of the gap is packaging, artifacts and hosted services, not agent mechanics.

Legend. Today: ✓ present, ◐ partial or experimental, ✗ missing, ? verify in Phase 0. Tier: Core (free; MIT or the NexCoreCode License, see section 12), Pro (paid Pack), Cloud (hosted service), Ent (enterprise). Phase: section 14.

| # | Capability (Claude reference) | Today | NexCoreCode target | Tier | Phase |
|---|---|---|---|---|---|
| 1 | Read, write, edit, glob, grep | ✓ | Keep | Core | P0 |
| 2 | Shell with filesystem sandbox | ✓ | Add a per-call network egress allowlist | Core | P1 |
| 3 | Ask, accept-edits and plan permission modes | ✓ | Keep; align names | Core | P0 |
| 4 | Auto mode with a risk classifier | ? | Rules plus a small-model classifier on any provider | Core | P2 |
| 5 | Project instructions (AGENTS.md, rule directories) | ? | AGENTS.md and rule directories | Core | P1 |
| 6 | Editable automatic memory | ? | Memory entries with "remember" and "forget" controls | Core | P2 |
| 7 | Compaction and idle summarization | ◐ | Add idle summarization | Core | P2 |
| 8 | Checkpoints and rewind | ? | Rewind to a turn with file restore | Core | P2 |
| 9 | Subagents and forks | ✓ | Keep | Core | P0 |
| 10 | Agent teams and shared tasks | ✓ | Keep | Core | P0 |
| 11 | Scripted fan-out workflows | ✓ | Keep | Core | P0 |
| 12 | Goals and todos | ✓ | Keep | Core | P0 |
| 13 | Background jobs and process monitors | ◐ | Monitor tool for long processes | Core | P2 |
| 14 | Local scheduled tasks | ◐ | Templates and a schedule UI | Core | P2 |
| 15 | Cloud scheduled tasks (machine off) | ✗ | Hosted runners | Cloud | P4 |
| 16 | Hooks with five handler types | ◐ | Native hook configuration: command, HTTP, MCP tool, prompt, agent | Core | P1 |
| 17 | In-process UI and behavior extensions | ◐ | Pack "mods" component | Core | P2 |
| 18 | Agent Skills | ✓ | Skills inside Packs; skill cost report | Core | P1 |
| 19 | Plugin bundles with typed components | ◐ | NexCore Pack (section 9) | Core | P1 |
| 20 | Marketplace with a trust panel | ◐ | Signed index v2, verified publishers, scanning, paid listings | Core, Cloud | P1–P3 |
| 21 | Plugin evals | ◐ | `nexcore pack eval` across models | Core | P1 |
| 22 | MCP client and server management | ✓ | Keep | Core | P0 |
| 23 | Interactive connectors (MCP app UI in chat) | ✗ | Render MCP app UI in a sandboxed frame | Core | P3 |
| 24 | OAuth connectors to SaaS tools | ◐ | Connector catalogue over MCP | Core | P2 |
| 25 | LSP code intelligence | ✓ | Keep | Core | P0 |
| 26 | Web search and fetch | ✓ | Keep | Core | P0 |
| 27 | Browser use | ✓ | Per-site permissions | Core | P2 |
| 28 | Computer use | ◐ | Linux support; per-app permissions | Core | P3 |
| 29 | Dictation and voice mode | ◐ | Thai and English dictation | Core | P3 |
| 30 | Terminal, SSH, saved environments | ✓ | Saved environments UI | Core | P2 |
| 31 | Git worktrees for parallel sessions | ◐ | Default for parallel threads | Core | P2 |
| 32 | Diff view, review and PR status | ◐ | PR status panel | Core | P2 |
| 33 | Automated code review and PR automation | ◐ | Ship Pack | Pro | P4 |
| 34 | Projects with a coordinator and parallel threads | ◐ | Basic coordinator free; advanced orchestration paid | Core, Pro | P4 |
| 35 | Usage meter with per-thread token split | ◐ | Cost per provider including cache | Core | P2 |
| 36 | Model picker with effort levels | ◐ | One effort scale mapped per provider | Core | P1 |
| 37 | Any provider with the user's own keys | ✓ | Capability profiles (section 11) | Core | P1 |
| 38 | One key for many models | ✗ | NexCore Gateway | Cloud | P3 |
| 39 | Artifacts: publish, version, share, comment | ◐ | NexCore Artifacts (section 10) | Core runtime, Cloud hosting | P2–P3 |
| 40 | Artifact types: docs, slides, sheets, design, data, whiteboard, motion | ✗ | Doc and Page free; Design, Slides and Data paid | Core, Pro | P2–P4 |
| 41 | Design systems synced from a repository | ◐ | `DESIGN.md` sync in the Design Pack | Pro | P3 |
| 42 | Office files (docx, xlsx, pptx, pdf) | ◐ | Keep and extend | Core | P0 |
| 43 | Install an artifact as a desktop app | ✗ | Electron mini-app windows | Pro | P5 |
| 44 | Remote control from another device | ◐ | Paired-device remote | Cloud | P4 |
| 45 | Cloud sessions | ✗ | Hosted runners | Cloud | P4 |
| 46 | Sync of settings, sessions and artifacts | ✗ | NexCore Sync, end-to-end encrypted | Cloud | P3 |
| 47 | Central policy, SSO and SCIM, audit, compliance export | ◐ | Policy file and admin console | Ent | P4 |
| 48 | Desktop, Web, CLI, TypeScript and Python SDKs, ACP | ✓ | Rebrand | Core | P0 |
| 49 | IDE extensions | ◐ | VS Code extension; ACP for Zed and JetBrains | Core | P4 |
| 50 | Thai user interface | ✗ | Add a Thai locale to the typed dictionaries | Core | P1 |

## 9. NexCore Pack: plugin architecture

A Pack is the unit of capability, distribution, trust and payment. It has three required layers:

1. **Engine** (native and deterministic): Cordis plugins that own state and heavy logic, such as a layout solver, linter, renderer, exporter or data engine. Engines expose services.
2. **Tools** (typed contracts): what a model may call. Each tool declares input and output schemas, an effect class, a default permission and a UI presenter, and wraps engine services.
3. **Skills** (procedural knowledge): Agent Skills that teach any model when and how to use the tools. A skill may declare the tools it needs and a phase policy.

Optional components: hooks, agents (subagent presets), MCP servers, LSP servers, commands, workflows, UI contributions (panels, cards, settings pages, themes), artifact types, eval suites and a configuration schema.

```mermaid
flowchart LR
  subgraph Pack["NexCore Pack (signed)"]
    M["Manifest"]
    E["Engine: Cordis services"]
    T["Tools: typed, effect class"]
    S["Skills: SKILL.md + phase policy"]
    X["Optional: hooks, agents, MCP, LSP, commands, workflows, UI, artifact types, evals"]
  end
  M --> E
  M --> T
  M --> S
  M --> X
  S -- "uses" --> T
  T -- "calls" --> E
  L["Pack loader: signature, entitlement, permissions"] --> Pack
  H["Harness core: loop, permissions, sandbox, Session log"] --> L
  P["Provider layer: capability profiles"] --> H
  Models[("Any model: DeepSeek, OpenAI-compatible, Anthropic, Gemini, local")] --> P
```

Manifest sketch (illustrative; field names are settled in the Phase 1 Agent Note):

```jsonc
{
  "name": "@nexcorecode/pack-design",
  "version": "0.1.0",
  "title": "Design studio",
  "license": { "spdx": "LicenseRef-NexCore-Commercial", "entitlement": "pack-design" },
  "engines": { "nexcore": ">=0.3 <1" },
  "requires": { "model": { "toolCalling": "required", "vision": "preferred", "minContextTokens": 64000 } },
  "permissions": { "filesystem": "workspace-write", "network": ["fonts.googleapis.com"], "secrets": [] },
  "components": {
    "engine": ["./engine/index.js"],
    "tools": ["./tools/*.tool.js"],
    "skills": ["./skills/design-landing-page"],
    "hooks": "./hooks.json",
    "agents": ["./agents/design-critic.md"],
    "mcp": "./mcp.json",
    "artifactTypes": ["./artifact-types/design"],
    "ui": ["./ui/index.js"],
    "evals": "./evals"
  },
  "config": "./config.schema.json"
}
```

**Loader pipeline.** Resolve the package; verify its signature and digest; check the harness version range; check the entitlement for paid Packs (a signed license file verified offline); show the permission list for consent on install and whenever an upgrade widens it; mount components as Cordis plugins in a fixed order (engine, tools, skills, hooks, UI); run the Pack's health check; record the Pack id, version and digest in the Session log when its tools or skills become model-visible. Unsupported or invalid fields fail at load with a message that names the field, following the repository rule that misconfiguration fails loud.

**Import adapters (read-only).** Agent Skill folders become Pack skills unchanged. MCP configurations and MCP bundles become the MCP component. A Claude Code plugin directory (manifest, skills, agents, hooks, MCP configuration) becomes a generated Pack manifest; its hooks run through the existing hook bridge, and every unsupported field is reported. opencode and Codex configurations follow if users ask.

**Skill and tool binding.** A skill states intent and procedure; its front matter names the tools it needs and optional phases. The harness then loads only those tools for the turn (a short tool list helps weaker models), applies the phase policy (each phase has an allowed tool set, a tool-choice rule of auto, required or one named tool, and an exit test computed by the engine), runs the engine's verifier after each write and returns the findings to the model, and logs each phase transition. This promotes the Engine-Artifacts phase harness to a harness service. Additions live under a namespaced front-matter key so other agents ignore them:

```yaml
---
name: design-landing-page
description: Build a landing page design on the canvas from a written brief.
nexcore:
  tools: [canvas.read, node.ops.apply, tokens.resolve, lint.run, render.preview]
  phases:
    - { id: brief, tools: [canvas.read], toolChoice: auto }
    - { id: layout, tools: [node.ops.apply, tokens.resolve], toolChoice: required, exit: lint-clean }
    - { id: critique, tools: [render.preview, lint.run], toolChoice: required, exit: critique-done }
---
```

**Effect classes and permissions.** `read` runs without asking; `write` runs inside the workspace under the sandbox; `destructive` asks unless policy allows it; `billable` spends money or credits and asks with the amount; `external` sends data outside the machine (network posts, messages) and asks. Permission modes map effect classes to decisions; auto mode adds a classifier for ambiguous calls.

**Marketplace trust.** Verified publisher tiers; automated scanning (static analysis, dependency audit, prompt-injection patterns in skills); permissions shown before install; signed releases; a revocation list checked at startup; a warning when a Pack ships hooks or executables that run without asking; a per-Pack data directory; uninstall disposes every effect.

**Distribution.** An npm-compatible tarball with the manifest, listed in a signed marketplace index. Index format 2 extends the existing format 1 with publisher, signature, permissions, price, entitlement id and eval results. Enterprises can host private indexes.

**Pack SDK.** `nexcore pack init | validate | eval | sign | publish`. `validate` checks the manifest, schemas, permission declarations, skill front matter and tool schemas; `eval` runs the Pack's suites on configured providers and writes the compatibility report shown on the marketplace page.

## 10. NexCore Artifacts: artifact system

An artifact is a durable, versioned, viewable result of agent work: a document, deck, design, sheet, dashboard, diagram or small app. An artifact type is a Pack component that supplies a content schema, a renderer, an authoring skill, content tools, a verifier, exporters and its default capabilities.

```mermaid
flowchart TB
  A["Agent turn"] -- "content tools (ops)" --> S[("Artifact store: versions + op log")]
  S --> R["Renderer in a sandboxed frame (strict CSP)"]
  R <--> B["Capability bridge: state, files, downloads, comments, ask-model, connectors, presence"]
  B --> C["Per-viewer consent"]
  S --> X["Exporters: HTML, PDF, PNG, PPTX, React"]
  S --> Sh["Sharing: local file, team link, public publish"]
```

1. **Store.** Local-first in the NexCore home directory (SQLite plus content-addressed blobs). Versions are monotonic; each is a snapshot plus the operations since the previous one. Writes carry `baseVersion`; a stale write is rejected and rebased or shown as a merge. Cloud sync is a paid service.
2. **Runtime.** Renderers run in a sandboxed frame in Web and Desktop under a strict CSP: no external network except policy-allowed font and CDN hosts, and all other calls through the bridge. A single HTML or Markdown file is the free baseline; typed artifacts use their type's renderer.
3. **Capability bridge.** A message-based RPC in which each artifact declares its capabilities and each capability is a separate permission: per-artifact state, user-picked files, downloads, comments, ask-model (the viewer's configured model, with a budget), connectors (MCP tools called with the viewer's own credentials after the viewer consents; tools with side effects need a click), presence for realtime collaboration (paid), speech, viewer identity and, later, desktop installation.
4. **Comments.** Threads anchored to element ids or text ranges. "Send to agent" posts the thread to the owning session; the agent's replies are logged.
5. **History.** List, type-aware diff through operations, restore; every agent edit is attributed to a session and turn.
6. **Sharing.** Private by default; a link inside a team workspace; public publishing on the Cloud tier. Abuse controls: no credential-collecting forms, a report button, rate limits, CSP enforced at the edge.
7. **Exporters** per type.
8. **Admin policy.** Disable artifacts, connector calls or public sharing; set retention.

Type roadmap: Doc (free; Markdown and blocks), Page (free; one HTML file), Design (paid; Engine-Artifacts), Slides (paid), Data dashboards (paid; connector-backed with validated charts), Sheet (paid, later), Diagram and whiteboard (basic free), Motion (later).

Authoring loop for any model: the skill teaches structure, tools apply operations, the verifier lints, the renderer previews (a screenshot goes back to vision-capable models; others get structured findings), a critique phase runs, and a version is published.

Repository mapping: new packages under a `nexcore` group (artifact store, client runtime, artifact tool, capability bridge, one package per type). A published artifact appears as a delivery card. Publishing and updating add Session events so the "model-visible ⟺ logged" rule holds; names and fields are settled in the Phase 2 Agent Note.

## 11. Model-agnostic provider layer

Each model has a capability profile, declared in configuration and refined by probes and evals:

| Field | Values |
|---|---|
| Tool calling | native, JSON mode, text parsing, none |
| Tool limits | parallel calls, strict schemas, tool count before quality drops |
| Inputs | vision, files, audio |
| Size | context window, maximum output |
| Reasoning control | none, levels, token budget |
| Prompt caching | none, automatic, explicit |
| Price | input, output, cache read and cache write per million tokens |
| Known failures | for example truncated long arguments or ignored tool choice |

Strategy selection combines a Pack's requirements with the model's profile:

- Native tool calls with the full tool list for strong models.
- Deferred tool loading through a search tool when the tool list is large.
- The phase harness with forced tool choice for models that drift.
- Constrained JSON output for models without native tools.
- Escalation of a failing step to a stronger model within the user's budget.

One effort scale (low to max) maps to each provider's control: reasoning effort, a thinking budget, or sampling plus verifier retries. Budgets apply per project and per thread, meters include cache tokens, fallbacks are explicit in configuration, and cheap local models handle classification and summarization. The optional Gateway gives one key for many models.

Evidence: a reproducible benchmark runs the same tasks across models with and without Packs, built on the repository's `benchmarks/` and recorded-session replay. Results become compatibility badges on marketplace pages.

## 12. Open-core business model

| Company | Free | Paid | Lesson |
|---|---|---|---|
| opencode | MIT coding agent with 229.5k GitHub stars | Go at $10 per month and Go Plus at $40 per month (curated open-weight models with usage limits); Console pay-as-you-go at cost plus a 4.6% + $0.31 fee per credit purchase; Enterprise policy files, SSO and SCIM | Sell model access and team control, not the agent |
| Obsidian | Free without limits; a commercial license is optional | Sync $4 per user per month billed annually ($5 monthly); Publish $8 per site per month annually ($10 monthly); Catalyst $25 once; commercial license $50 per user per year | Charge for services with real running costs; stay 100% user-supported |
| JetBrains Marketplace | Free plugins | 15% commission on paid plugins, capped at 25%; monthly payouts from $200 | Reference terms for a paid plugin marketplace |
| Zed | Editor free with the user's own keys | Pro $10 per month plus token spend (default total $20), hosted models at list price plus 10%; Business | Charge for hosted AI and admin control |

NexCoreCode offer (hypotheses to validate):

| Layer | Contents | License | Price hypothesis |
|---|---|---|---|
| Core | Harness, CLI, Web, Desktop, SDKs, base Packs (files, shell, web, MCP, LSP, subagents, workflows, skills), Pack SDK, marketplace client, Doc and Page artifacts, any provider with the user's keys | MIT for code built on DeepSeek Harness; the NexCoreCode License for new NexCoreCode code, including the Pack SDK, schema and index | Free |
| Pro Packs | Design studio (Engine-Artifacts), Slides and Docs studio, Data dashboards, Ship (review, CI fixes, approvals), Team orchestrator, and a Thai business Pack to validate (e-Tax invoice formats, PromptPay QR, Thai document templates, PDPA checks) | Commercial (see licensing) | $5–8 per Pack per month, or a bundle at $12–15 per month ($120–144 per year) |
| Cloud | Sync (end-to-end encrypted), Publish (artifacts with custom domains), Rooms (realtime collaboration), Gateway (one key, many models), cloud runners | Service | Sync $4–5 per month; Publish $8–10 per site per month; Gateway at cost plus a fee; runners by usage |
| Marketplace | Third-party paid Packs | Publisher's choice | 15% commission |
| Team and Enterprise | Shared workspaces, central policy, SSO and SCIM, audit and compliance export, private marketplace, on-premises gateway, support | Commercial | Team $20–30 per seat per month; Enterprise by quote |

Illustrative path to $1M ARR: 4,000 Pro subscribers × $10 × 12 = $480k; 2,000 Sync or Publish subscribers × $5 × 12 = $120k; 50 teams × 20 seats × $25 × 12 = $300k; 15% of $50k monthly marketplace sales = $90k; total about $0.99M. At 2–4% free-to-paid conversion this needs roughly 100k–200k monthly active free users, so growth depends on the open core and on measurable Pack quality across models. These are assumptions to test, not forecasts.

Licensing:

- Owner policy: everything NexCoreCode builds, adds or redesigns may be used and modified, but not sold or offered as a competing commercial product. New NexCoreCode code uses the NexCoreCode License 1.1 (`LicenseRef-NexCoreCode-1.1`), the owner's own license: it allows use and modification by individuals for personal or non-commercial purposes and a 30-day evaluation by organizations, and leaves what users make with it to them; any use by or for a company, or for commercial work, needs a commercial license; it forbids selling the code, making money from it as a product or service, launching a competing product from it (free or paid, renamed or not), and giving modified copies to anyone. The [trademark policy](../TRADEMARKS.md) covers the NexCoreCode name and logo. [LICENSING.md](../LICENSING.md) defines which files it covers: an SPDX header, a package license field, or a listed directory.
- The code built on DeepSeek Harness stays MIT with DeepSeek's copyright notice, including NexCoreCode's later changes to those files. MIT cannot be withdrawn, so anyone can still build a competitor from that code here or upstream. The restriction protects only new NexCoreCode code, so new and redesigned features go into new NexCoreCode-licensed files or packages, which matches the repository rule that new behavior goes into plugins.
- The NexCoreCode License limits commercial use, so it is not an OSI open source license; describe NexCoreCode code as source-available.
- The Pack SDK, manifest schema and index format are NexCoreCode code; the NexCoreCode License lets third parties write and sell their own Packs that follow those formats and include the published interface definitions they need.
- Paid Packs and server code use commercial terms (a proprietary EULA).
- Alternatives considered for the source-available code: FSL-1.1 (non-compete for two years, then MIT or Apache-2.0); PolyForm Shield 1.0.0 (permanent non-compete, but it allows selling products that do not compete); PolyForm Noncommercial 1.0.0 (forbids all commercial use, including use inside a business); Elastic License 2.0 (forbids only offering the software as a managed service); BSL 1.1 (a custom use grant with a change date). `SUL-1.0` was adopted first; on 2026-12-11 the owner replaced it with the NexCoreCode License 1.0 because `SUL-1.0` still allowed free competing redistribution and renamed forks. On 2026-12-12 the owner replaced 1.0 with the stricter NexCoreCode License 1.1, which no longer allows use inside a business or for commercial work without a commercial license.
- Outside contributions to NexCoreCode files need a contributor license agreement, which is not yet written.
- Entitlements: a signed license file verified offline and refreshed online, with a grace period; a missing entitlement fails loudly with an actionable message; core features are never gated.
- Payments, **decision needed**: a merchant of record for global VAT and GST (Paddle, Lemon Squeezy or Stripe with tax handling); confirm support for a Thailand-registered seller and Thai VAT.

[nexcorecode-open-core.md](nexcorecode-open-core.md) breaks this model into repository milestones and lists the steps that wait for the owner.

Moats: engine quality backed by cross-model eval evidence; Thai and Southeast Asian localization and business Packs; marketplace network effects; trust (open core, private by default, local first, no telemetry by default).

## 13. Rebrand plan

Constraints:

- MIT requires keeping the copyright and permission notice; keep `LICENSE` and add NexCoreCode's notice for new work.
- Upstream brand guidelines: do not use "DeepSeek Harness" as the product name, do not imply endorsement, replace logos; "built on DeepSeek Harness" is allowed.
- Before launch, check "NexCoreCode" with the Thai Department of Intellectual Property and in target markets, and confirm the `@nexcorecode` npm scope (already used by Engine-Artifacts), domain and GitHub organization. "Harness" is also the trademark of an unrelated software company; use it descriptively ("NexCoreCode, an open agent harness") and get legal advice before making it part of the registered name.
- No Session format, event or discriminator renames for branding.

Stages:

Owner decision: rename everything (R1, R2 and R3), accepting that upstream merges become harder. [nexcorecode-rebrand.md](nexcorecode-rebrand.md) holds the rename mapping, exclusions, milestones and checks.

- **R1 Surface.** README and website titles, desktop product name and window titles, icons generated from the NexCoreCode logo, the about dialog, a `nexcore` command next to `dsh`. Any user-visible identifier change gets an upgrade guide entry.
- **R2 Identity.** Home directory and environment variables (`~/.nexcore`, `NEXCORE_HOME`) with an explicit `nexcore migrate-home` command, desktop app id and update channel, Python distribution names. Each change gets an upgrade guide entry, as the repository requires for externally perceptible breaking changes.
- **R3 Package scope.** Rename the `@deepseek-ai/` scope to `@nexcorecode/` across about 41,000 references with a codemod script kept in the repository, so the same mapping can be applied again to each upstream release.

Upstream sync: keep an `upstream` remote for DeepSeek Harness, run the rename codemod on each upstream release before merging it, put NexCoreCode code in new packages, keep core patches small and documented, and record the divergence policy in an Agent Note.

`ncc` is not recommended as the command name because an existing npm build tool already installs a binary with that name; check `nexcore` the same way before R1.

## 14. Roadmap

Weeks count from kickoff; the chart assumes kickoff on 2026-12-14. Phases overlap where their teams differ.

| Phase | Weeks | Scope | Exit criteria |
|---|---|---|---|
| P0 Foundation | 0–2 | Fork hygiene (upstream remote, CI green), owner decisions (name, licenses, first paid Pack), R1–R3 rebrand, parity verification for P0 and P1 rows, Thai locale scaffold | A1 and A4 for P0 rows; decisions recorded |
| P1 Pack v0 | 2–8 | Manifest, loader, signed index v2, entitlement check, `nexcore pack` CLI, import adapters, native hook configuration, effort scale, capability profiles, Thai locale | A2 and A3 |
| P2 Artifacts v0 | 6–14 | Store, sandboxed runtime, capability bridge (state, files, downloads, comments, ask-model), Doc and Page types, delivery cards, auto mode, editable memory, monitors, usage meter | Create, version, comment on and export an artifact; CSP and bridge permission tests; snapshot coverage |
| P3 Monetization v1 | 12–20 | Design Pack (Engine-Artifacts renderer and bridge), marketplace payments through a merchant of record, license server, Sync and Publish beta, Gateway beta, interactive connector rendering | Purchase, entitlement, install and revocation tested end to end in staging; first paying users |
| P4 Teams | 18–30 | Project coordinator with parallel threads on worktrees, Rooms, Ship Pack, central policy, SSO, audit, cloud runners, VS Code extension | A five-person team pilot completes a real project |
| P5 Evidence and expansion | ongoing | Public cross-model benchmark report, Slides and Data Packs, artifact desktop apps, third-party publisher program | Published, reproducible results; third-party paid Packs live |

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  title NexCoreCode roadmap (weeks from kickoff)
  section Core
  P0 Foundation           :p0, 2026-12-14, 14d
  P1 Pack v0              :p1, after p0, 42d
  P2 Artifacts v0         :p2, 2027-01-25, 56d
  section Business
  P3 Monetization v1      :p3, 2027-03-08, 56d
  P4 Teams                :p4, 2027-04-19, 84d
  P5 Evidence             :p5, 2027-03-08, 180d
```

Metrics: GitHub stars and contributors; weekly active installs (opt-in); Pack eval scores per model; free-to-paid conversion; monthly churn; marketplace sales.

## 15. Risks and open questions

| Risk | Mitigation |
|---|---|
| The full rename makes upstream merges expensive | Apply the rename codemod to each upstream release before merging; new code in new packages; small documented core patches; fixed merge cadence |
| Trademark and copying claims | Original names and UI; no Anthropic or DeepSeek marks; clean-room implementation from public documentation only; trademark search before launch |
| Malicious or vulnerable Packs | Signing, scanning, declared permissions, sandbox, revocation list, verified publishers |
| Competitors fork the MIT code, or strip entitlement checks | The NexCoreCode License forbids selling NexCoreCode code or competing with it, and the trademark policy keeps the name and logo; the MIT code stays free to fork; put paid value in hosted services and continuously improved engines; fair prices; trust |
| Weaker models fail complex tool use | Phase harness, verifiers, evals and per-model compatibility badges |
| Payments and tax for a Thai company selling worldwide | Merchant of record; accountant review |
| Abuse of public publishing (phishing, malware) | Content rules, reporting, moderation, strict CSP, no credential forms |
| Team capacity against a 400-package monorepo with strict gates | Focus on Pack, Artifacts and one paid Pack first; defer Teams |
| Overclaiming against Claude | Publish measured results only |

Open questions for the owner:

1. Rebrand scope: decided, a full rename (R1, R2 and R3).
2. Product and command name: "NexCoreCode" with `nexcore`?
3. License: decided, the NexCoreCode License 1.1 for NexCoreCode code, which individuals may use and modify for personal or non-commercial purposes, which companies and commercial work need a commercial license for, and which may not be sold or offered as a competing product, plus the trademark policy. Confirm the licensor's legal name.
4. First paid Pack: the Design studio from Engine-Artifacts (recommended)?
5. First market: Thai developers and SMEs, global developers, or both?
6. Merchant of record and the selling entity.
7. Keep syncing upstream long term?
8. Hosting region and data residency for Cloud services.

## 16. Sources

- Claude resources: https://claude.com/resources
- Claude changelog: https://claude.com/changelog
- Claude Code documentation index: https://code.claude.com/docs/llms.txt
- Claude Code desktop: https://code.claude.com/docs/en/desktop.md
- Claude Code artifacts: https://code.claude.com/docs/en/artifacts.md
- Claude Code hooks: https://code.claude.com/docs/en/hooks.md
- Claude Code tools reference: https://code.claude.com/docs/en/tools-reference.md
- Claude Code commands: https://code.claude.com/docs/en/commands.md
- Claude Code permission modes: https://code.claude.com/docs/en/permission-modes
- Claude Code mods: https://code.claude.com/docs/en/plugins/mods/overview
- Claude Code changelog: https://code.claude.com/docs/en/changelog.md
- Claude Platform documentation index: https://platform.claude.com/llms.txt
- Claude Platform release notes: https://platform.claude.com/docs/en/release-notes/overview.md
- opencode repository: https://github.com/anomalyco/opencode
- OpenCode Go: https://opencode.ai/en/go
- OpenCode Console/Zen: https://opencode.ai/en/docs/zen
- OpenCode Enterprise: https://opencode.ai/en/docs/enterprise
- Obsidian pricing: https://obsidian.md/pricing
- Obsidian about: https://obsidian.md/about
- 100% user-supported: https://stephango.com/vcware
- JetBrains Marketplace revenue share: https://plugins.jetbrains.com/docs/marketplace/revenue-sharing-and-fees.html
- Zed plans and pricing: https://zed.dev/docs/account/plans-and-pricing.md
