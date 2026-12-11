---
kind: upgrade-guide
description: "Python SDK 的安装名改为 `nexcorecode-harness-sdk`，导入名改为 `nexcorecode_harness`；其运行时 wheel 的安装名改为 `nexcorecode-harness-runtime-bin`，并提供 `nexcore` 命令。"
---

# Python SDK 更名为 `nexcorecode-harness-sdk`

[English](guide.md) | 中文

## 变更

Python 发行包和模块改为新名称：

| 之前 | 之后 |
|---|---|
| 发行包 `deepseek-harness-sdk` | `nexcorecode-harness-sdk` |
| 模块 `deepseek_harness` | `nexcorecode_harness` |
| 运行时发行包 `deepseek-harness-runtime-bin` | `nexcorecode-harness-runtime-bin` |
| 运行时模块 `deepseek_harness_runtime` | `nexcorecode_harness_runtime` |
| 运行时控制台命令 `dsh` | `nexcore`，并保留 `dsh` 作为别名 |
| 运行时可执行文件 `deepseek-harness-sdk-runtime-<platform>-<arch>` | `nexcorecode-harness-sdk-runtime-<platform>-<arch>` |
| 默认资源缓存 `~/.cache/deepseek-harness/resources` | `~/.cache/nexcorecode-harness/resources` |

SDK 的类、函数和选项保持不变，因此只需修改导入语句。旧模块名不会保留为别名，所以仍导入 `deepseek_harness` 的代码会报 `ModuleNotFoundError`。

运行时会把 Office 旁路组件重新下载到新的缓存目录，因此升级后可以删除旧目录 `~/.cache/deepseek-harness`。设置 `DSH_RESOURCE_CACHE` 时仍以其值覆盖默认目录。本版本中 `DSH_RUNTIME_MODE`、`DSH_RESOURCE_CACHE` 和 `DSH_OFFICE_SIDECAR` 变量保持原名。

## 迁移

1. 卸载旧发行包并安装新发行包：

   ```sh
   pip uninstall -y deepseek-harness-sdk deepseek-harness-runtime-bin
   pip install nexcorecode-harness-sdk
   ```

   如果项目固定了依赖版本，请在 `pyproject.toml` 或 `requirements.txt` 中把 `deepseek-harness-sdk` 替换为 `nexcorecode-harness-sdk`，然后更新锁文件。

2. 替换代码中的模块名。下面的命令会处理当前目录下的文件：

   ```sh
   grep -rlE "deepseek_harness(_runtime)?" --include=*.py . | xargs sed -i.bak -E "s/deepseek_harness(_runtime)?/nexcorecode_harness\1/g"
   ```

3. 在运行运行时控制台命令的脚本中，把 `dsh` 替换为 `nexcore`。本版本中 `dsh` 别名仍可使用。
4. 确认下面的命令没有任何输出：

   ```sh
   grep -rnE "deepseek[-_]harness[-_](sdk|runtime)|deepseek_harness" --include=*.py --include=*.toml --include=*.txt .
   ```
