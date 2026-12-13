---
kind: upgrade-guide
description: "插件和 profile 的 manifest 在 `package.json` 中使用 `nexcore` 键和 `engines.nexcore`；旧的 `dsh` 键和 `engines.dsh` 仍可读取。"
---

# `package.json` 中的 `nexcore` manifest 键

[English](guide.md) | 中文

## 变更

`package.json` 中声明组合包、profile 或 Client 包的部分现在名为 `nexcore`，兼容版本范围为 `engines.nexcore`。

| 之前 | 之后 |
|---|---|
| `dsh.bundle` | `nexcore.bundle` |
| `dsh.profile` | `nexcore.profile` |
| `dsh.client` | `nexcore.client` |
| `dsh.manifestVersion` | `nexcore.manifestVersion` |
| `engines.dsh` | `engines.nexcore` |

读取方在存在 `nexcore` 时使用它，否则回退到 `dsh`，因此为早期版本编写的包和 profile 无需修改即可继续使用，也不会产生警告。同时包含两个键的 `package.json` 只读取 `nexcore`。

新建的 profile 使用 `nexcore` 写入。插件管理器或 Desktop 应用修改仍只有 `dsh` 键的 profile 时，会继续写入该键，使早期版本仍能读取该 profile。

生成的插件市场索引把每个版本的范围同时写入 `engines.nexcore` 和 `engines.dsh`，使早期版本仍能看到该范围。插件管理器的消息和错误现在使用 `nexcore.bundle` 和 `engines.nexcore`。

此变更影响组合包、Client 包和 profile 的作者，以及读取或编辑这些部分的脚本。

## 迁移

1. 在你发布的每个组合包或 Client 包中，把 `package.json` 里的 `dsh` 键改名为 `nexcore`，把 `engines.dsh` 改名为 `engines.nexcore`。只有在仍需支持此变更之前发布的宿主时，才保留 `dsh` 和 `engines.dsh`。
2. profile 无需修改。如需把 profile 迁移到新键，请在没有 `nexcore` 命令为它运行时，把其 `package.json` 中的 `dsh` 改名为 `nexcore`。
3. 更新读取 `package.json.dsh` 或 `engines.dsh` 的脚本，使其先读取 `nexcore`，再回退到 `dsh`。
4. 启动一个 profile，确认其组合包与之前一样加载，再确认下面的命令对你修改过的包没有任何输出：

   ```sh
   grep -rnE '"dsh"[[:space:]]*:' <changed package.json files>
   ```
