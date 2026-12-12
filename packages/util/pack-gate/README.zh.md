---
description: "Pack 加载器挂载 NexCore Pack 前运行的权益关卡：免费 Pack 直接通过，付费 Pack 需要已安装、已签名并授予其权益的许可证。"
kind: "package-library"
---

# dsh-pack-gate

[English](README.md) | 中文

## 概述

决定某个 NexCore Pack 能否挂载的库。免费 Pack 不读取任何内容即可通过，因此免费核心永远不需要账号。付费 Pack 只有在 NexCoreCode 主目录中有一个许可证文件由受信任的签发方密钥签名、并授予其清单声明的权益时才能通过；否则拒绝信息会说明每个许可证文件的问题以及应放在哪里。它基于 [pack-entitlement](../pack-entitlement/README.zh.md) 和 [pack-manifest](../pack-manifest/README.zh.md)。本包属于 NexCoreCode 代码，采用 NexCoreCode License 1.1（`LicenseRef-NexCoreCode-1.1`）许可；见 [LICENSING.md](../../../LICENSING.md)。

## 目录

- [使用本包](#use-this-package)
- [API](#api)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

它是库，不是服务或插件：没有 `ctx`，也没有注册。Pack 加载器在检查 Pack 的签名和版本范围之后、挂载任何组件之前，用已校验的清单调用 `gatePack`，决定不是 `allowed` 时就停止：

```ts
import type { TrustedKey } from '@nexcorecode/harness-pack-entitlement'
import { gatePack } from '@nexcorecode/harness-pack-gate'
import type { PackManifest } from '@nexcorecode/harness-pack-manifest'

declare const manifest: PackManifest
declare const trustedKeys: readonly TrustedKey[]
declare const logger: { warn(message: string): void }

const decision = await gatePack(manifest, { trustedKeys })
if (!decision.allowed) throw new Error(decision.message)
if (decision.paid && decision.warning) logger.warn(decision.warning)
```

许可证文件位于 NexCoreCode 主目录下的 `data/pack-gate/licenses/`，默认是 `~/.nexcore/data/pack-gate/licenses/`。只按名称顺序读取 `*.json` 文件，最多 256 个；过大或无法读取的文件会报告为被拒绝，其余文件照常检查。目录不存在表示没有安装许可证。

调用方传入它信任的签发方密钥。空列表会拒绝所有付费 Pack，在所有者发布签发方密钥之前这是安全的状态。过期不到 7 天的许可证仍允许其 Pack 加载，并返回带有宽限期结束日期的警告；`graceMs` 和 `clockSkewMs` 可覆盖默认值。

信息中的路径按用户看到的形式给出，例如 `$NEXCORE_HOME/data/pack-gate/licenses`，不会给出本机的绝对路径。

-----

<a id="api"></a>
## API

```ts
import { gatePack, readInstalledLicenses } from '@nexcorecode/harness-pack-gate'
```

| 导出 | 作用 |
|---|---|
| `gatePack(manifest, options)` | `PackGateDecision`：免费 Pack 允许；有权益的付费 Pack 允许并带许可证 id，宽限期内另带警告；其他情况拒绝并带信息。 |
| `readInstalledLicenses(options)` | 每个已安装许可证文件及其判定，供状态命令使用。 |
| `packLicenseDirectory(home?)` | 许可证目录的绝对路径，不会创建。 |
| `packLicenseDirectoryDisplay(home?, env?)` | 用户看到的同一目录。 |
| `PACK_LICENSE_DIR_SEGMENTS`、`LICENSE_FILE_EXTENSION`、`MAX_LICENSE_FILES` | `data` 类别下的 `pack-gate/licenses`、`.json` 和 256。 |
| `DEFAULT_GRACE_MS`、`DEFAULT_CLOCK_SKEW_MS` | 7 天和 5 分钟。 |
| `LicenseDirectoryOptions`、`InstalledLicense`、`PackGateDecision` | 记录类型。 |

<a id="model-experience"></a>
## 模型体验

无，因为产品中还没有任何代码调用本包；拒绝信息将通过 Pack 加载器到达用户，而不是模型请求。

#### KV Cache 影响

无；本包既不组装也不发送提供方请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **尚无使用方** — 挂载 Pack 组件的 Pack 加载器是计划中的后续工作；在它出现之前没有 Pack 会被把关。
- **没有签发方密钥** — 所有者尚未发布签发方密钥，调用方没有可信任的密钥，所有付费 Pack 都会被拒绝。
- **没有在线刷新或吊销** — 许可证只做离线校验；在宽限期结束前刷新许可证以及检查吊销列表属于许可证服务器。
- **许可证需手动安装** — `nexcore pack license import` 和 `license status` 随 `nexcore pack` 命令提供。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
