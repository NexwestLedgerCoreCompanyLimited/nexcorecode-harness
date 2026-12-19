# Contributing

English | [中文](CONTRIBUTING.zh.md)

Thank you for your interest in NexCoreCode Harness (`nexcore`).

NexCoreCode Harness is in developer preview and under active development. Review the [safety notice](SAFETY.md), [licensing terms](LICENSING.md), and [trademark policy](TRADEMARKS.md) before contributing.

## Ways to contribute

- **Report bugs and request features** using [GitHub Issues](https://github.com/NexwestLedgerCoreCompanyLimited/nexcorecode-harness/issues) and the repository issue templates. For security vulnerabilities, do not open a public issue; follow [SECURITY.md](SECURITY.md).
- **Ask questions and share ideas** in [GitHub Discussions](https://github.com/NexwestLedgerCoreCompanyLimited/nexcorecode-harness/discussions).
- **Build plugins and Packs** that follow the published manifest and interface formats. See [LICENSING.md](LICENSING.md#pack-sdk-and-third-party-packs) for how third-party Packs are licensed.
- **Submit documentation fixes and code changes** according to the licensing terms below.

## Licensing and contributor agreements

This repository holds code under more than one license (see [LICENSING.md](LICENSING.md)):

- **MIT-licensed files** (code originating from DeepSeek Harness, including modifications to those files): contributions are accepted under the [MIT License](LICENSE).
- **NexCoreCode-licensed files** (`LicenseRef-NexCoreCode-1.1`): outside contributions require a contributor license agreement with Nexwest Ledger Core Company Limited, which is not yet available, so pull requests modifying those files cannot be accepted yet.

## Development workflow

See [docs/development.md](docs/development.md) and [AGENTS.md](AGENTS.md) for repository conventions, commands, and verification gates.

1. Run commands with Node.js 24.9+ and the pinned `pnpm` version from `package.json`.
2. Keep documentation bilingual when editing paired files (`.md`, `.zh.md`, `.i18n.yaml`) and run `pnpm run verify-translation-pairing`.
3. Follow the [Code of Conduct](CODE_OF_CONDUCT.md) in all project spaces.
