---
kind: upgrade-guide
description: "The Python SDK installs as `nexcorecode-harness-sdk` and imports as `nexcorecode_harness`, and its runtime wheel installs as `nexcorecode-harness-runtime-bin` with a `nexcore` command."
---

# The Python SDK is renamed to `nexcorecode-harness-sdk`

English | [中文](guide.zh.md)

## Change

The Python distributions and modules have new names:

| Before | After |
|---|---|
| distribution `deepseek-harness-sdk` | `nexcorecode-harness-sdk` |
| module `deepseek_harness` | `nexcorecode_harness` |
| runtime distribution `deepseek-harness-runtime-bin` | `nexcorecode-harness-runtime-bin` |
| runtime module `deepseek_harness_runtime` | `nexcorecode_harness_runtime` |
| runtime console command `dsh` | `nexcore`, with `dsh` kept as an alias |
| runtime executable `deepseek-harness-sdk-runtime-<platform>-<arch>` | `nexcorecode-harness-sdk-runtime-<platform>-<arch>` |
| default resource cache `~/.cache/deepseek-harness/resources` | `~/.cache/nexcorecode-harness/resources` |

The SDK's classes, functions and options are unchanged, so only the import lines change. The old module names are not kept as aliases, so code that still imports `deepseek_harness` fails with `ModuleNotFoundError`.

The runtime downloads the Office sidecar again into the new cache directory, so the old directory `~/.cache/deepseek-harness` can be deleted after the upgrade. A `DSH_RESOURCE_CACHE` value overrides the default as before. The `DSH_RUNTIME_MODE`, `DSH_RESOURCE_CACHE` and `DSH_OFFICE_SIDECAR` variables keep their names in this release.

## Migration

1. Uninstall the old distributions and install the new ones:

   ```sh
   pip uninstall -y deepseek-harness-sdk deepseek-harness-runtime-bin
   pip install nexcorecode-harness-sdk
   ```

   In a project that pins its dependencies, replace `deepseek-harness-sdk` with `nexcorecode-harness-sdk` in `pyproject.toml` or `requirements.txt`, then update the lock file.

2. Replace the module names in your code. This command does it for the files under the current directory:

   ```sh
   grep -rlE "deepseek_harness(_runtime)?" --include=*.py . | xargs sed -i.bak -E "s/deepseek_harness(_runtime)?/nexcorecode_harness\1/g"
   ```

3. In scripts that run the runtime's console command, replace `dsh` with `nexcore`. The `dsh` alias still works in this release.
4. Confirm that this command prints nothing:

   ```sh
   grep -rnE "deepseek[-_]harness[-_](sdk|runtime)|deepseek_harness" --include=*.py --include=*.toml --include=*.txt .
   ```
