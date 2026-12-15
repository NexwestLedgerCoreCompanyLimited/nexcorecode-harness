---
description: "Assistants page for the dsh web client: named assistants, each with its own role, conversation, and status, beside the Code page."
kind: "package-reference"
---
# @nexcorecode/harness-client-ui-assistants

English | [中文](README.zh.md)

## Summary

Splits the web client's main area into two Sidebar pages, Code and Assistants. Code is the existing conversation page. Assistants lists named assistants, each with an avatar, a role, its own Session in a chosen Workspace, and its live status, and shows the selected assistant's conversation beside the list. Use it to keep several standing assistants, such as a marketer and a content writer, each in its own conversation.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

The plugin adds two rows at the top of the Sidebar's page list. **Code** selects the existing `conversation` main panel, so the coding experience is unchanged. **Assistants** selects this package's main panel. Both rows render only while the current Peer may call `settings/update`, because the roster is saved through the settings Remote.

The Assistants page has a list on the left and the selected assistant on the right:

- **List:** each row shows the avatar, the name, and a status line. While the assistant's Session runs, waits for an answer, has an unread reply, or failed, the line names that state and a state dot follows it; otherwise the line is the first line of the role.
- **Empty page:** with no assistants, the page offers three templates (marketing planner, ads manager, content writer) and a blank start. A template only fills the editor; nothing is saved until the user creates it.
- **Create and edit:** the editor takes a name, an optional avatar (an emoji or letters; the name's first character otherwise), a color, a role, and a Workspace. The most recently updated Workspace is the default.
- **Conversation:** the selected assistant's Session renders in the shared embedded conversation, Chat view only. Open in Code shows the same Session on the Code page.
- **Delete:** removes the assistant from the list only. Its Session stays and remains reachable from Code.

Creating an assistant saves it, then starts it: the plugin creates a Session in the chosen Workspace, names it after the assistant, and queues the role as the first message. An assistant whose start failed keeps a Start button. Editing the name renames the Session; editing the role queues a message with the new role.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

The roster is this plugin's synced Config field `roster`, declared `.volatile()` in `src/index.ts`, so every browser of the same Host sees the same list. The page reads it through the injected `config.roster` observable and writes it with `ctx.remote.settings.update('ui-assistants', { roster }, revision)`, the plugin's profile entry id as the namespace. `src/client/actions.ts` serializes writes, reads the latest revision before each one, and retries a write rejected with `settings/conflict` up to three times.

Each assistant's conversation is an ordinary Session. The page creates it with `ctx.sessions.create`, briefs it with `rename` and a queued `prompt` through `ctx.sessions.using`, and holds the shown one with `ctx.sessions.retain` under the `assistants` reference source. The right pane provides that Session to the `assistants.conversation` single slot, whose occupant renders `conversation.content` in its embedded variant with the New Session hero until the first message lands. Picking another Workspace in that hero changes nothing, so the assistant stays in its own Workspace.

Status comes from `useSessionStatus`, the same table the Workspace list reads.

-----

<a id="model-experience"></a>
## Model Experience

Indirectly, through the assistant's Session: the role reaches the model as an ordinary queued user message, and the Session's preset owns the rest of the model context.

#### KV Cache effect

None beyond that message; the page itself adds nothing to a model request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- An assistant's role is a user message, not a system prompt, so a long conversation can drift from it; editing the role sends it again. Assistant Sessions also appear in Code's Session list, and the generic settings page may show the raw `roster` field. Concurrent edits from two browsers rely on the revision retry, and the page has no reordering, search, or per-assistant model choice yet.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
