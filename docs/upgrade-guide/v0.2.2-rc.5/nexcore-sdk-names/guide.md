---
kind: upgrade-guide
description: "The SDK classes are now `NexCoreCodeHarness` and `NexCoreCodeHarnessOptions` or `NexCoreCodeHarnessConfig`; the `DeepSeekHarness*` names stay as aliases."
---

# `NexCoreCodeHarness` SDK class names

English | [中文](guide.zh.md)

## Change

The high-level SDK classes have new names in both SDKs.

| SDK | Before | After |
|---|---|---|
| TypeScript | `DeepSeekHarness` | `NexCoreCodeHarness` |
| TypeScript | `DeepSeekHarnessOptions` | `NexCoreCodeHarnessOptions` |
| Python | `DeepSeekHarness` | `NexCoreCodeHarness` |
| Python | `DeepSeekHarnessConfig` | `NexCoreCodeHarnessConfig` |

The old names still import and refer to the same classes, so existing code runs unchanged. The TypeScript aliases are marked deprecated. Error messages from the Python SDK now name NexCoreCode Harness instead of DeepSeek Harness.

This change affects code that imports the SDK classes and tests that match SDK error messages.

## Migration

1. Replace the old names with the new ones in your imports and type annotations.
2. Update any test or log filter that matches "DeepSeek Harness" in a Python SDK error message to match "NexCoreCode Harness".
3. Run your SDK code and confirm that it behaves as before, then confirm that this command prints nothing from the files you changed:

   ```sh
   grep -rn "DeepSeekHarness" <changed files or directories>
   ```
