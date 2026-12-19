# 贡献

[English](CONTRIBUTING.md) | 中文

感谢你关注 NexCoreCode Harness（`nexcore`）。

NexCoreCode Harness 目前处于开发者预览阶段，仍在积极迭代。参与贡献前请先阅读[安全说明](SAFETY.zh.md)、[许可说明](LICENSING.md)和[商标政策](TRADEMARKS.md)。

## 参与方式

- **报告缺陷与提出需求**：使用 [GitHub Issues](https://github.com/NexwestLedgerCoreCompanyLimited/nexcorecode-harness/issues) 及仓库内置的 Issue 模板。若发现安全漏洞，请勿提交公开 Issue，请遵循 [SECURITY.md](SECURITY.md)。
- **提问与交流想法**：前往 [GitHub Discussions](https://github.com/NexwestLedgerCoreCompanyLimited/nexcorecode-harness/discussions)。
- **构建插件与 Pack**：按已发布的 manifest 与接口格式编写插件或 Pack。第三方 Pack 的许可说明见 [LICENSING.md](LICENSING.md#pack-sdk-and-third-party-packs)。
- **提交文档修正与代码改动**：请按下方许可条款提交。

## 许可与贡献者协议

本仓库包含多种许可证下的代码（详见 [LICENSING.md](LICENSING.md)）：

- **MIT 许可文件**（源自 DeepSeek Harness 的代码及其后续改动）：按 [MIT License](LICENSE) 接受贡献。
- **NexCoreCode 许可文件**（`LicenseRef-NexCoreCode-1.1`）：外部贡献需要与 Nexwest Ledger Core Company Limited 签署贡献者许可协议（CLA），该协议目前尚未提供，因此暂不接受修改这些文件的外部 PR。

## 开发流程

仓库约定、命令与验证门禁见 [docs/development.zh.md](docs/development.zh.md) 与 [AGENTS.md](AGENTS.md)。

1. 使用 Node.js 24.9+ 以及 `package.json` 固定的 `pnpm` 版本运行命令。
2. 修改成对的双语文档（`.md`、`.zh.md`、`.i18n.yaml`）时同步更新另一语言，并运行 `pnpm run verify-translation-pairing`。
3. 在所有项目交流空间遵守[行为准则](CODE_OF_CONDUCT.md)。
