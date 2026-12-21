# NexCoreCode Harness

[English](README.md) | 中文

NexCoreCode Harness（`nexcore`）是适用于任意模型的开放 agent harness（智能体框架）：引擎、类型化工具和 skill 都以插件形式提供。它基于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 构建，DeepSeek Harness 是由 [DeepSeek AI](https://deepseek.com) 开发的开源 agent harness。NexCoreCode Harness 是独立项目，未获 DeepSeek 背书。

它沿用**一切皆插件**的架构，运行于 [Cordis](https://github.com/cordiverse/cordis) 之上，其设计参见论文 [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512)。

文档：请从[用户指南](docs/user/index.zh.md)开始。上游 DeepSeek Harness 的文档位于 [https://deepseek-harness.github.io/deepseek-harness/](https://deepseek-harness.github.io/deepseek-harness/)。

## 开发者预览

NexCoreCode Harness 处于 _开发者预览_ 阶段，正在快速迭代。**未来将出现破坏兼容性的变更。**

运行本项目前，请阅读[安全说明](SAFETY.zh.md)。

<a id="run"></a>

## 运行

### 通过 `npm` 运行

`@nexcorecode/harness` 包尚未发布到 npm。发布之前，请[从源码运行](#run-from-source)。

<a id="run-from-source"></a>

### 从源码运行

安装 `Node.js` 24.9 或更高版本以及 `pnpm`，然后在仓库源码中运行：

```sh
git clone https://github.com/NexwestLedgerCoreCompanyLimited/nexcorecode-harness.git
cd nexcorecode-harness
pnpm install
pnpm run build
pnpm nexcore web
```

`pnpm run build` 会准备仓库产物。`pnpm nexcore web` 会直接使用这些已构建产物，不会重新构建；它默认在 `http://127.0.0.1:3080` 启动 Web UI，本机启动时还会用默认浏览器打开页面。通过 SSH 启动时只打印宿主机 URL，因为本地转发地址由 SSH 客户端或编辑器持有。传入 `--no-open` 可仅运行服务器而不打开浏览器。详见 [Web UI 指南](docs/user/guide/index.zh.md)。

## 模型与提供商

NexCoreCode Harness 不附带提供商额度。请添加自己的 DeepSeek、Anthropic、OpenAI 或已安装目录中其他提供商的密钥，或配置自定义 OpenAI 兼容端点（例如 Ollama、LM Studio 或 vLLM）。首次运行引导时选择**配置其他提供商**，即可直接打开**设置 → 模型**。详见[模型配置指南](docs/user/guide/providers.zh.md)。

OpenCode Zen（`opencode`）与 OpenCode Go（`opencode-go`）可使用你自己的 OpenCode API 密钥。OpenCode 的免费层模型仅限在 OpenCode 应用内使用，其网关会拒绝其他客户端，因此本目录不提供这些模型。

## 社区与支持

NexCoreCode Harness 目前还没有公开的社区渠道。

## 参与贡献

参见 [CONTRIBUTING.md](CONTRIBUTING.zh.md)。

## 开发

请先阅读[开发指南](docs/development.zh.md)与[架构文档](docs/architecture.zh.md)。

`pnpm run dev:web` 会在一个终端里完成构建、启动，并在源码修改时重建 client bundle；`make help` 列出 Web 与 Desktop 对应的 Make target。完整表格见开发指南的「应用命令」一节。

面向 agent：请遵循 [AGENTS.md](AGENTS.md)。

## 引用

NexCoreCode Harness 基于 DeepSeek Harness 构建。引用上游项目时请使用：

```bibtex
@misc{deepseek-harness2026,
  title={DeepSeek Harness: Everything is a Plugin},
  author={DeepSeek-AI},
  year={2026},
  publisher={GitHub},
  howpublished={\url{https://github.com/deepseek-ai/deepseek-harness}},
}
```

## 许可证

NexCoreCode Harness 的代码采用多种许可证。来自 DeepSeek Harness 的文件继续采用 [MIT 许可证](LICENSE)，NexCoreCode 新增的代码采用 [NexCoreCode License 1.1](licenses/NexCoreCode-1.1.md)，允许个人和非商业用途的使用和修改；在公司内或用于商业工作需要商业许可证，并且不允许出售或推出竞争产品。[LICENSING.md](LICENSING.md) 说明每个文件适用哪种许可证，[商标政策](TRADEMARKS.md) 适用于 NexCoreCode 名称和标志。

第三方依赖及其许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
