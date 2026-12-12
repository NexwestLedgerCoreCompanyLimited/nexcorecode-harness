---
description: "nexcore pack 命令：从已签名的索引列出 NexCore Pack，通过插件安装器安装和移除它们，并导入和查看 Pack 许可证文件。"
kind: "package-library"
---

# dsh-pack-cli

[English](README.md) | 中文

## 概述

`nexcore pack` 背后的库。它从已签名的 [Pack 索引](../pack-index/README.zh.md) 列出 Pack，在显示所请求的权限后把精确版本安装到 profile，移除 Pack，并导入和查看 [pack-gate](../pack-gate/README.zh.md) 检查的许可证文件。[CLI](../../../apps/cli/README.zh.md) 把它连接到终端、本构建信任的密钥以及 `nexcore plugin` 安装器。本包属于 NexCoreCode 代码，采用 NexCoreCode License 1.1（`LicenseRef-NexCoreCode-1.1`）许可；见 [LICENSING.md](../../../LICENSING.md)。

## 目录

- [使用本包](#use-this-package)
- [API](#api)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

它是库，不是服务或插件：没有 `ctx`，也没有注册。命令如下：

```text
nexcore pack list --index <file>
nexcore pack install <name>[@<version>] --index <file> --profile <name> [--yes]
nexcore pack remove <name> --profile <name>
nexcore pack license import <file>
nexcore pack license status
```

`list` 打印每个 Pack 的最新版本、发布者、价格显示，对于付费 Pack 还会显示已安装的许可证是否授予其权益。索引中的普通插件不会列出。

`install` 选择最新版本，或 `@` 后指定的版本，并首先拒绝没有授予其权益的许可证的付费 Pack。然后打印该版本请求的权限，除非给出 `--yes`，否则不安装任何内容，因此同意总是明确的。安装器会收到来自索引的精确安装规格；CLI 以 `nexcore plugin --profile <name> add <spec>` 运行它。

`license import` 把许可证文件复制到 NexCoreCode 主目录下的 `data/pack-gate/licenses/`，权限仅限所有者，按内容哈希命名，因此重复导入不会有影响，并打印其判定。它拒绝不是许可证信封的文件，但会导入暂时无法校验的许可证，因为签发方密钥可能随后续构建提供。`license status` 打印每个已安装文件及其判定。

退出码：成功为 0，拒绝或失败为 1，用法错误为 2。

-----

<a id="api"></a>
## API

```ts
import { NEXCORE_INDEX_KEYS, NEXCORE_ISSUER_KEYS, runPackCommand } from '@nexcorecode/harness-pack-cli'
```

| 导出 | 作用 |
|---|---|
| `runPackCommand(args, context)` | 运行一个命令并返回其退出码；参数或文件有误时不会抛出。 |
| `NEXCORE_INDEX_KEYS`、`NEXCORE_ISSUER_KEYS` | 本构建信任的索引密钥和许可证签发方密钥；在所有者创建之前都为空。 |
| `PackCommandContext` | 输出函数、受信任的密钥、安装器，以及可选的主目录、环境、时钟和工作目录。 |
| `PackInstaller` | `install(target, profile)` 和 `remove(name, profile)`，各自返回退出码。 |

<a id="model-experience"></a>
## 模型体验

无，因为命令输出到用户的终端，不发送模型请求。

#### KV Cache 影响

无；本包既不组装也不发送提供方请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **尚无受信任的密钥** — 在所有者创建索引和签发方密钥对之前，两个密钥列表都为空，因此所有索引都会以 `unknown-key` 被拒绝，也没有许可证可以生效。
- **只支持本地索引文件** — `--index` 接受文件路径；获取托管索引要等所有者发布索引。本地索引中的图标必须是绝对 `https` URL，因为文件没有 Web 源。
- **不比对完整性** — 索引中的 `integrity` 值尚未与下载的包比对；pnpm 自身的仓库校验仍然有效。
- **尚无 Pack 加载器** — 在 Pack 加载器挂载其组件并调用关卡之前，已安装的 Pack 只是普通的 profile 包。
- **没有交互式同意** — 权限会被显示并通过 `--yes` 接受；只列出新增权限的升级提示属于加载器。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
