---
description: "离线校验已签名的 NexCore Pack 许可证文件，并据此作出 Pack 加载器所需的权益判定。"
kind: "package-library"
---

# dsh-pack-entitlement

[English](README.md) | 中文

## 概述

无运行时依赖的库：离线校验付费 NexCore Pack 的已签名许可证文件，并判定某个 Pack 的权益是否获准。它实现[开源核心计划](../../../plans/nexcorecode-harness.md#12-open-core-business-model)中的权益规则：离线校验已签名的许可证文件、到期后留有宽限期、拒绝时给出明确且可操作的说明、免费核心不受任何限制。[开源核心里程碑](../../../plans/nexcorecode-open-core.md)中计划的 Pack 加载器是它的第一个使用方；目前已发布的产品中还没有任何代码调用它。本包属于 NexCoreCode 代码，采用 NexCoreCode License 1.1（`LicenseRef-NexCoreCode-1.1`）许可；见 [LICENSING.md](../../../LICENSING.md)。

## 目录

- [使用本包](#use-this-package)
- [API](#api)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

它是库，不是服务或插件：没有 `ctx`、没有注册、没有状态、没有 I/O。调用方读取许可证文件，并提供受信任的签发方公钥、当前时间和两个策略时间窗；这些都没有默认值。

许可证文件是含四个成员的 JSON 对象：

```json
{ "format": 1, "keyId": "nexcore-2026", "payload": "<base64url JSON>", "signature": "<base64url Ed25519>" }
```

payload 解码后包含 `licenseId`、`licensee`、`entitlements`（互不重复的非空字符串）、`issuedAt` 和 `expiresAt`（带时区的 ISO 8601 日期时间）。签名精确覆盖解码后的 payload 字节，因此 payload 内的键顺序和空白不影响校验。未知的 payload 成员会被忽略。

把每个文件的文本传给 `verifyLicenseFile`。它依次检查大小、JSON 结构、格式、签发方公钥、签名、payload，最后检查日期，并返回一个结论：

| 结论 | 何时 |
|---|---|
| `active` | `expiresAt` 之前。 |
| `grace` | 从 `expiresAt` 起的 `graceMs` 之内；权益仍然有效，`graceEndsAt` 说明截止时间。 |
| `expired` | 宽限期之后。 |
| `rejected` | 文件过大、格式错误、属于其他格式版本、由不受信任的公钥签名、签名不符，或签发时间晚于当前时间超过 `clockSkewMs`。`reason` 与 `detail` 说明具体原因。 |

许可证文件有问题时不会抛出异常。受信任公钥、时间或策略时间窗无效时抛出 `TypeError`，因为那是调用方的错误。

然后把所有结论连同 Pack 名称、它声明的权益和一句补救说明传给 `decideEntitlement`。`active` 的许可证优先于处于 `grace` 的许可证。拒绝说明会写出 Pack、权益、每个许可证文件的问题，最后附上补救说明，例如：`@nexcorecode/pack-design needs the "pack-design" entitlement, but license lic_001 expired on 2027-01-01T00:00:00.000Z. Install a license that includes it.`

-----

<a id="api"></a>
## API

```ts
import { decideEntitlement, verifyLicenseFile } from '@nexcorecode/harness-pack-entitlement'
```

| 导出 | 作用 |
|---|---|
| `verifyLicenseFile(text, options)` | 单个许可证文件的 `LicenseVerdict`。 |
| `decideEntitlement(verdicts, request)` | `EntitlementDecision`：获准时给出许可证 id 及是否处于宽限期，拒绝时给出说明。 |
| `LICENSE_FILE_FORMAT` | 本包读取的格式版本，`1`。 |
| `MAX_LICENSE_FILE_LENGTH` | 可接受的最大文件文本长度，64 Ki 个 UTF-16 码元，在解析前检查。 |
| `LicensePayload`、`TrustedKey`、`VerifyLicenseOptions`、`LicenseVerdict`、`LicenseRejectionReason`、`EntitlementDecision` | 记录类型。 |

<a id="model-experience"></a>
## 模型体验

无，因为产品中还没有代码调用本包；拒绝说明将经由 Pack 加载器到达用户，而不是进入模型请求。

#### KV Cache 影响

无；本包既不组装也不发送提供方请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **尚无使用方**——读取已安装许可证文件并调用 `decideEntitlement` 的 Pack 加载器属于后续的开源核心里程碑；在此之前没有任何 Pack 受到限制。
- **没有在线刷新或吊销**——计划由许可证服务器在线刷新许可证；本包只离线校验文件，因此被吊销的许可证在到期并度过宽限期之前仍然有效。
- **不负责签发**——签发许可证属于许可证服务器，它在本仓库之外以商业条款运行。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
