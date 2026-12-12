---
description: "已签名的 NexCore Pack 索引（格式 2）：包裹插件市场索引的 Ed25519 信封，外加 Pack 发布者、权益、价格显示、权限、完整性和评测字段。"
kind: "package-library"
---

# dsh-pack-index

[English](README.md) | 中文

## 概述

读取 NexCore Pack 索引的库，Pack 浏览器和 `nexcore pack` 命令将从该索引列出 Pack。索引文件是一个签名信封：以 base64url 字节表示的索引 JSON、针对这些字节的 Ed25519 签名，以及生成该签名的索引密钥 id；签名通过调用方信任的密钥校验之前，不会读取其中任何内容。索引本身是 [plugin-market-index](../plugin-market-index/README.zh.md) 的格式 1 加上 Pack 字段，Pack 权限由 [pack-manifest](../pack-manifest/README.zh.md) 检查。本包属于 NexCoreCode 代码，采用 NexCoreCode License 1.0（`LicenseRef-NexCoreCode-1.0`）许可；见 [LICENSING.md](../../../LICENSING.md)。

## 目录

- [使用本包](#use-this-package)
- [API](#api)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

它是库，不是服务或插件：没有 `ctx`，也没有注册。调用方获取索引文件，连同它信任的索引密钥一起传入文本，只从被接受的结果中列出 Pack：

```ts
import { isPaidListing, readSignedPackIndex, type PackIndexPlugin, type TrustedIndexKey } from '@nexcorecode/harness-pack-index'

declare const text: string
declare const indexUrl: string
declare const trustedKeys: readonly TrustedIndexKey[]
declare function show(plugin: PackIndexPlugin, paid: boolean): void

const result = readSignedPackIndex(text, { trustedKeys, indexUrl })
if (!result.ok) throw new Error(`${result.reason}: ${result.message}`)
for (const plugin of result.index.plugins) show(plugin, isPaidListing(plugin))
```

拒绝有六种原因之一：`too-large`（文本超过 8 MiB）、`malformed`、`unsupported-format`、`unknown-key`、`bad-signature` 或 `invalid-index`；无效索引会给出第一个问题的 JSON 路径，例如 `$.plugins[0].versions[1].pack.permissions.filesystem`。

带有 `pack` 对象的插件就是 Pack。其 `pack` 包含发布者（`id`、`name`、`verified`）、Pack 付费时许可证必须授予的权益，以及最多 40 个字符的显示用价格字符串，价格只允许与权益同时出现。此时 Pack 的每个版本都带有自己的 `pack` 对象，包含其清单请求的权限、可选的 npm `sha512-` 完整性值，以及最多 32 条评测结果（提供方、模型、通过数、总数、Unix 秒时间）。没有 `pack` 的插件就是普通的格式 1 插件。两种格式都未定义的成员会被丢弃，但 `pack` 对象中的未知成员会被拒绝，以免价格或权限中的拼写错误被悄悄忽略。

价格只是用于显示的文本；这里不会收取任何费用，付费 Pack 能否加载由 [pack-gate](../pack-gate/README.zh.md) 中的权益关卡决定。

-----

<a id="api"></a>
## API

```ts
import { isPaidListing, parsePackIndex, readSignedPackIndex } from '@nexcorecode/harness-pack-index'
```

| 导出 | 作用 |
|---|---|
| `readSignedPackIndex(text, options)` | `PackIndexResult`：带签名密钥 id 的已校验索引，或拒绝原因和信息；只有受信任密钥格式错误时才抛出 `TypeError`。 |
| `parsePackIndex(value, indexUrl)` | 校验已验证签名的索引文档；抛出 `MarketIndexError` 或 `PackIndexError`。 |
| `isPaidListing(plugin)` | 列出的插件是否为带权益的 Pack。 |
| `PackIndexError` | 带 JSON `path` 和违反规则的错误。 |
| `PACK_INDEX_FORMAT`、`MAX_PACK_INDEX_LENGTH` | 2，以及 8 MiB 文本。 |
| `TrustedIndexKey`、`PackIndex`、`PackIndexPlugin`、`PackIndexVersion`、`PackListing`、`PackPublisher`、`PackVersionDetails`、`PackEvalResult`、`PackIndexResult`、`PackIndexRejectionReason` | 记录类型。 |

<a id="model-experience"></a>
## 模型体验

无，因为产品中还没有任何代码调用本包；索引通过 Pack 列表到达用户，而不是模型请求。

#### KV Cache 影响

无；本包既不组装也不发送提供方请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **尚无使用方** — `nexcore pack` 命令和 Pack 浏览器是计划中的后续工作；在它们出现之前不会读取任何索引。
- **没有索引密钥或托管索引** — 所有者尚未创建索引签名密钥或发布索引，调用方没有可信任的密钥，所有索引都会以 `unknown-key` 被拒绝。
- **没有签名工具** — 本包只做校验；构建并签名索引的工具应与所有者的密钥管理放在一起。
- **这里不检查完整性** — `integrity` 值是为安装器携带的，由安装器与下载的包比对。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
