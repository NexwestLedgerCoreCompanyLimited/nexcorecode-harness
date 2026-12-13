---
kind: upgrade-guide
description: "SDK 类现在名为 `NexCoreCodeHarness` 以及 `NexCoreCodeHarnessOptions` 或 `NexCoreCodeHarnessConfig`；`DeepSeekHarness*` 名称作为别名保留。"
---

# `NexCoreCodeHarness` SDK 类名

[English](guide.md) | 中文

## 变更

两个 SDK 中的高层 SDK 类都有了新名称。

| SDK | 之前 | 之后 |
|---|---|---|
| TypeScript | `DeepSeekHarness` | `NexCoreCodeHarness` |
| TypeScript | `DeepSeekHarnessOptions` | `NexCoreCodeHarnessOptions` |
| Python | `DeepSeekHarness` | `NexCoreCodeHarness` |
| Python | `DeepSeekHarnessConfig` | `NexCoreCodeHarnessConfig` |

旧名称仍可导入，并指向相同的类，因此现有代码无需修改即可运行。TypeScript 别名已标记为弃用。Python SDK 的错误消息现在使用 NexCoreCode Harness，而不是 DeepSeek Harness。

此变更影响导入 SDK 类的代码，以及匹配 SDK 错误消息的测试。

## 迁移

1. 在导入语句和类型标注中，把旧名称替换为新名称。
2. 如果测试或日志过滤器匹配 Python SDK 错误消息中的 "DeepSeek Harness"，改为匹配 "NexCoreCode Harness"。
3. 运行你的 SDK 代码，确认其行为与之前相同，再确认下面的命令对你修改过的文件没有任何输出：

   ```sh
   grep -rn "DeepSeekHarness" <changed files or directories>
   ```
