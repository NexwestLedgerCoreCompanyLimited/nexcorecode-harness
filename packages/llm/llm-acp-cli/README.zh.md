---
description: "基于 ACP 的本地 CLI 适配器：把已安装的 CLI 代理作为隐藏的模型提供方来驱动，包含免费层模型。"
kind: "package-reference"
---

# @nexcorecode/harness-llm-acp-cli

[English](README.md) | 中文

## 概述

`@nexcorecode/harness-llm-acp-cli` 把本地安装的 CLI 代理作为隐藏的 LLM 提供方来驱动。它通过 stdio 与 CLI 使用 Agent Client Protocol 通信，把对话作为一条提示发送，并把子进程的会话更新转换为 harness 的流式块。CLI 提供的模型（包括免费层）出现在模型选择器中，而 CLI 进程本身不会出现在用户终端里。子进程的工具请求通过每次调用独立的 localhost MCP 端点交由本 harness 的工具执行器处理，权限、超时与取消仍由 harness 掌握。该包默认休眠，当设置段落指定 CLI 命令时激活。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## 使用本包

当组合需要借用本地 CLI 代理的模型时挂载本插件——通常是因为 CLI 账户已能访问本部署没有 API 密钥的模型。`providers` 的每个键都是请求通过 `GenerateOptions.provider` 选择的路由名。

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

### 要求

- CLI 安装在同一台机器上并支持 ACP（OpenCode 为 `opencode acp`）。
- CLI 账户已登录；适配器不处理 CLI 自身的凭据。

### 配置一条路由

`displayName` 在选择器中显示提供方名称。`command` 与 `args` 默认为 `opencode acp`。`model` 固定子进程会话启动时使用的模型，与会话 `model` 配置项的值（`provider/model`）匹配；未知的固定值会让调用失败，而不是悄悄换用别的模型。`permission` 回答子进程的权限请求——`reject`（默认）全部拒绝，`allow` 选择第一个允许项——因为请求不会呈现给人类。`env` 在子进程 seam 已清理的父环境之上追加子进程环境变量。未设置 `cwd` 时使用启动进程的目录。

<a id="understand-the-implementation"></a>
## 理解实现

每次模型调用都通过子进程 seam 启动 CLI，协议流走管道，诊断输出到 harness 的 stderr。调用依次执行 ACP `initialize`、`session/new`（挂载 MCP 桥接）、可选的 `session/set_config_option`（固定模型）以及 `session/prompt`。会话更新映射为 harness 的块：消息块转为文本增量，思考块转为推理增量，工具调用更新转为工具调用块，用量更新在终止 finish 前转为 usage 块。

关闭遵循阶梯：stdin EOF 给子进程刷新窗口，随后是 seam 的终止升级（SIGTERM、宽限期、SIGKILL）并证明整个受管进程范围已退出。调用方中止时发送 `session/cancel` 并关闭子进程。

模型目录在子进程首个会话后读取并按路由缓存，后续调用会刷新。零价格或以 `free` 命名的条目在选择器中带有 `Free` 徽标。未挂载工具执行器的部署仍可服务提示；此时工具调用会以清晰的信息失败。

<a id="further-exploration"></a>
## 进一步探索

- [Agent Client Protocol](https://agentclientprotocol.com) - 本适配器使用的协议。
- [`@nexcorecode/harness-llm`](../llm/README.zh.md) - 本适配器实现的 seam。
- [`@nexcorecode/harness-subprocess`](../../subprocess/subprocess/README.zh.md) - 管理子进程生命周期的启动 seam。
- [`@nexcorecode/harness-subagent-acp`](../../subagent/subagent-acp/README.zh.md) - 仓库内现有的进程外 ACP 客户端先例。

<a id="model-experience"></a>
## 模型体验

### 经由 CLI 子进程的提供方请求

#### 模型看到什么

子进程收到的是渲染为一条 ACP 提示的对话：先是系统文本，然后是按角色标注的消息（`[assistant]`、`[tool]` 等），工具结果以子进程可读的文本折入。子进程自己的系统提示、工具和上下文管理仍是它自己的；本适配器不重写它们。文本与推理以独立的块返回，工具调用以原始 JSON 参数字符串流式输出。

#### 令牌影响

子进程拥有自己的上下文窗口与压缩，因此 harness 的令牌统计只看到子进程报告的内容：`usage_update` 转为表示上下文占用的 usage 块（`used`），没有可计费的提示/补全拆分。发往子进程的请求不携带 harness 归因头，因为本次模型调用没有 HTTP 请求离开本进程。

#### KV 缓存影响

每次调用都会启动新的 CLI 子进程，因此调用之间没有复用：子进程的提示缓存只在单个会话内建立，harness 不会在模型调用之间保留缓存前缀。在一次调用内，提示是一条稳定的前缀，只发送一次。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- 仅文本输入输出：图片与文件不会转发给 CLI。
- 子进程拥有自己的上下文窗口与压缩；harness 只看到最终流，而不是子进程的内部步骤。
- 令牌用量是 `usage_update` 报告的上下文占用，而非可计费的提示/补全计数。
- MCP 桥接在单次调用期间监听 localhost，并以每次调用独立的 bearer token 保护；不会跨越到其他进程的调用。
- 流式传输按到达顺序映射子进程更新；未来的 ACP 更新类型会被接收但不会显示，直到被映射。

### 开发备注

<details>
<summary>维护者工作上下文 — 点击展开</summary>

本开发备注是非权威的工作上下文：未决方向与维护者笔记。已发布的行为与已接受的理据见上文各节、包代码以及关联的 Agent Notes。

- 模型列表来自子进程的 `model` 配置项，按组展平。指定模型是一次 `session/set_config_option` 请求，因此子进程的拒绝会以 ACP 错误呈现，而不是静默回退。
- MCP 桥接是 localhost 的 Streamable HTTP 端点（为动态工具列表使用底层 MCP `Server`），因为 ACP 的 stdio MCP 条目会启动独立进程，而同进程服务器共享外层调用的取消与工具执行器。
- 已使用真实的 `opencode acp` CLI（2.6.4）验证：免费层模型通过本适配器应答，`stopReason: end_turn`，推理块与答案分离。

</details>

<a id="dev-note"></a>
