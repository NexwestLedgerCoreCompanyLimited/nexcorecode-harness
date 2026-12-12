---
description: "NexCore Pack 清单格式 1：nexcore-pack.json 的类型、逐字段指出错误的校验，以及升级时的权限检查。"
kind: "package-library"
---

# dsh-pack-manifest

[English](README.md) | 中文

## 概述

定义 NexCore Pack 清单 `nexcore-pack.json` 格式 1 并对其进行校验的库。校验一次性按路径报告所有无效或未知字段，Pack 作者可以一次全部改正。`widenedPermissions` 告诉加载器某次升级是否要求超出用户已同意的权限。[开源核心里程碑](../../../plans/nexcorecode-open-core.md)中的 Pack 加载器是它的第一个使用方；目前已发布的产品中还没有任何代码调用它。本包属于 NexCoreCode 代码，采用 NexCoreCode License 1.1（`LicenseRef-NexCoreCode-1.1`）许可；见 [LICENSING.md](../../../LICENSING.md)。

## 目录

- [使用本包](#use-this-package)
- [API](#api)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

它是库，不是服务或插件：没有 `ctx`、没有注册、没有状态、没有 I/O。调用方读取清单文件并把文本传给 `parsePackManifestJson`，或把已解析的值传给 `validatePackManifest`。

清单以 `nexcore-pack.json` 放在 Pack 包的根目录：

```json
{
  "format": 1,
  "name": "@nexcorecode/pack-design",
  "version": "0.1.0",
  "title": "Design studio",
  "license": { "spdx": "LicenseRef-NexCore-Commercial", "entitlement": "pack-design" },
  "engines": { "nexcore": ">=0.3 <1" },
  "requires": { "model": { "toolCalling": "required", "vision": "preferred", "minContextTokens": 64000 } },
  "permissions": { "filesystem": "workspace-write", "network": ["fonts.googleapis.com"], "secrets": [] },
  "components": { "engine": ["./engine/index.js"], "tools": ["./tools/*.tool.js"], "skills": ["./skills/design-landing-page"] },
  "config": "./config.schema.json"
}
```

| 字段 | 规则 |
|---|---|
| `format` | 必填；`1`。 |
| `name`、`version` | 必填；npm 包名和精确的 SemVer 版本。 |
| `title`、`description` | `title` 必填，最多 80 个字符；`description` 可选，最多 500 个字符。 |
| `license.spdx` | 必填；Pack 自身许可证的 SPDX 表达式或 `LicenseRef-` 标识。 |
| `license.entitlement` | 可选；小写 id，例如 `pack-design`。声明了它的 Pack 是付费 Pack（`isPaidPack`），加载器在挂载前要求该权益。 |
| `engines.nexcore` | 可选；兼容的 NexCoreCode 版本的 SemVer 范围。 |
| `requires.model` | 可选；`toolCalling` 和 `vision` 取 `required` 或 `preferred`，`minContextTokens` 为正整数。 |
| `permissions.filesystem` | 必填；`none`、`read-only`、`workspace-write` 或 `full-access`。 |
| `permissions.network` | 可选，省略时为空；小写主机名，或用 `*.host` 表示该主机的所有子域名，不含协议、端口、路径或 IP 地址。 |
| `permissions.secrets` | 可选，省略时为空；大写密钥名，例如 `OPENAI_API_KEY`。 |
| `components` | 必填，至少包含 `engine`、`tools`、`skills`、`agents`、`artifactTypes`、`ui`（非空列表）或 `hooks`、`mcp`、`evals`（各一个路径）之一。 |
| `config` | 可选；Pack 配置 JSON Schema 的路径。 |

所有路径都以 `./` 开头并留在 Pack 内：不含 `..`、`\`、`**` 或空段。列表组件可以在路径段内使用 `*`；单路径字段不可以。每一层的未知字段都会失败，拼错的字段不会悄悄通过。校验不在磁盘上解析路径，不把 `engines.nexcore` 与运行中的版本比较，也不检查权益；这些属于加载器。

已安装的 Pack 有新版本时，调用 `widenedPermissions(consented, next.permissions)`。空列表表示升级不需要新的同意。否则每行列出一项新增权限，例如 `filesystem: from read-only to workspace-write` 或 `network: cdn.example.org`。已被先前 `*.` 模式覆盖的主机不会列出。

-----

<a id="api"></a>
## API

```ts
import { parsePackManifestJson, validatePackManifest, widenedPermissions } from '@nexcorecode/harness-pack-manifest'
```

| 导出 | 作用 |
|---|---|
| `parsePackManifestJson(text)` | 针对文件文本返回 `PackManifestResult`；大小或 JSON 错误是空路径上的一条问题。 |
| `validatePackManifest(value)` | 针对已解析的值返回 `PackManifestResult`：清单，或带路径和说明的全部问题。 |
| `isPaidPack(manifest)` | 清单是否声明了 `license.entitlement`。 |
| `validatePackPermissions(value, path?)` | 只校验 `permissions` 规则，问题路径位于 `path` 之下，供列出版本权限的 Pack 索引使用。 |
| `isEntitlementId(value)` | 某个值是否为清单接受的权益 id。 |
| `widenedPermissions(previous, next)` | `next` 相对 `previous` 新增的每项权限的可读行。 |
| `PACK_MANIFEST_FORMAT`、`PACK_MANIFEST_FILE`、`MAX_PACK_MANIFEST_LENGTH` | `1`、`nexcore-pack.json`，以及解析前检查的 256 Ki 个 UTF-16 码元。 |
| `PackManifest`、`PackLicense`、`PackRequirements`、`PackModelRequirements`、`PackPermissions`、`PackComponents`、`PackManifestIssue`、`PackManifestResult`、`FilesystemAccess`、`ModelNeed` | 记录类型。 |

<a id="model-experience"></a>
## 模型体验

无，因为产品中还没有任何代码调用本包；清单错误将通过 Pack 加载器和 `nexcore pack` 命令到达 Pack 作者或用户，而不是模型请求。

#### KV Cache 影响

无；本包既不组装也不发送提供方请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **尚无使用方** — Pack 加载器和 `nexcore pack validate` 是后续的开源核心里程碑；在此之前不会读取任何清单。
- **没有 JSON Schema 文件** — 编辑器还不能补全或检查 `nexcore-pack.json`；格式稳定后可以再生成 schema。
- **仅格式 1** — 计划草图中尚未确定的字段，例如技能前言中的阶段策略和健康检查，还不属于该格式，会作为未知字段失败。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
