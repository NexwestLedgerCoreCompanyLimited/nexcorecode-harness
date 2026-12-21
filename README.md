# NexCoreCode Harness

English | [中文](README.zh.md)

NexCoreCode Harness (`nexcore`) is an open agent harness that works with any model: engines, typed tools and skills arrive as plugins. It is built on [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), the open-source agent harness developed by [DeepSeek AI](https://deepseek.com). NexCoreCode Harness is an independent project, and DeepSeek does not endorse it.

It keeps the **everything-is-a-plugin** architecture and runs on [Cordis](https://github.com/cordiverse/cordis), whose design is described in [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512).

Documentation: start with the [user guide](docs/user/index.md). The upstream DeepSeek Harness documentation is at [https://deepseek-harness.github.io/deepseek-harness/](https://deepseek-harness.github.io/deepseek-harness/).

## Developer preview

NexCoreCode Harness is in _developer preview_ and iterating rapidly. **THERE WILL BE COMPATIBILITY-BREAKING CHANGES.**

Review the [safety notice](SAFETY.md) before running the project.

## Run

### Run from `npm`

The `@nexcorecode/harness` package is not published to npm yet. Until it is, [run from source](#run-from-source).

### Run from source

Install `Node.js` 24.9 or later and `pnpm`, then run from a repository checkout:

```sh
git clone https://github.com/NexwestLedgerCoreCompanyLimited/nexcorecode-harness.git
cd nexcorecode-harness
pnpm install
pnpm run build
pnpm nexcore web
```

`pnpm run build` prepares the repository artifacts. `pnpm nexcore web` uses those built artifacts without rebuilding, starts the Web UI at `http://127.0.0.1:3080` by default and opens it in the default browser for a local launch. An SSH launch only prints the host URL because the SSH client or editor owns the local forwarded address. Pass `--no-open` to run the server without opening a browser. See [Web UI guide](docs/user/guide/index.md).

## Models and providers

NexCoreCode Harness does not include provider credits. Add your own key for DeepSeek, Anthropic, OpenAI, other providers in the installed catalog, or configure a custom OpenAI-compatible endpoint such as Ollama, LM Studio, or vLLM. During first-run onboarding, choose **Configure another provider** to open **Settings → Models** directly. See the [model configuration guide](docs/user/guide/providers.md).

OpenCode Zen (`opencode`) and OpenCode Go (`opencode-go`) work with your own OpenCode API key. OpenCode's free-tier models are limited to the OpenCode app and rejected by its gateway from other clients, so they are not offered in the catalog.

## Community and support

NexCoreCode Harness does not have public community channels yet.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Development

Start with the [development guide](docs/development.md) and [architecture documentation](docs/architecture.md).

`pnpm run dev:web` builds, serves, and rebuilds client bundles on source edits in one terminal, and `make help` lists the matching Make targets for Web and Desktop; the guide's application commands section owns the full table.

For agents, follow [AGENTS.md](AGENTS.md).

## Citation

NexCoreCode Harness is built on DeepSeek Harness. To cite the upstream project:

```bibtex
@misc{deepseek-harness2026,
  title={DeepSeek Harness: Everything is a Plugin},
  author={DeepSeek-AI},
  year={2026},
  publisher={GitHub},
  howpublished={\url{https://github.com/deepseek-ai/deepseek-harness}},
}
```

## License

NexCoreCode Harness holds code under more than one license. Files that came from DeepSeek Harness stay under the [MIT license](LICENSE), and new NexCoreCode code is licensed under the [NexCoreCode License 1.1](licenses/NexCoreCode-1.1.md), which allows personal and non-commercial use and modification; use in a company or for commercial work needs a commercial license, and selling it or launching a competing product is not allowed. [LICENSING.md](LICENSING.md) says which license covers which file, and the [trademark policy](TRADEMARKS.md) covers the NexCoreCode name and logo.

Third-party dependencies and their licenses are disclosed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
