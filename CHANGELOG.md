# Changelog

All notable changes for `NexwestLedgerCoreCompanyLimited/nexcorecode-harness` are recorded here.

## Unreleased

### Added
- `@nexcorecode/harness-llm-acp-cli`: an LLM adapter that drives a locally installed CLI agent over the Agent Client Protocol as a hidden subprocess. It lists the models the CLI offers (free-tier entries included, badged `Free`), forwards the conversation as one prompt, and lets the child borrow this harness's tools through a localhost MCP endpoint, so permissions, timeouts, and cancellation stay the harness's. Mounted dormant in the base bundle; routes come from a `llm-acp-cli:` settings section.
- First-run onboarding now offers **Configure another provider**, which completes the onboarding step and opens **Settings → Models** so users can configure a third-party provider or custom endpoint with their own credentials.
- Documentation for bring-your-own-provider setup, including OpenCode Zen (`opencode`) and OpenCode Go (`opencode-go`) with a user's own `OPENCODE_API_KEY`, and local or custom OpenAI-compatible endpoints.

### Fixed
- The installed-wheel real API CI step now skips when `DEEPSEEK_API_KEY_EXTERNAL` is absent instead of failing the build, so forks and repos without the secret stay green while the deterministic keyless obligations still gate.
- OpenCode free-tier models now appear in the model selector with a **Free** badge instead of being filtered out of the installed pi-ai catalog. The OpenCode gateway may still refuse those zero-priced entries outside the OpenCode app with HTTP 403 (`FreeTierError`) or 429 (`FreeUsageLimitError`) even with a valid API key, and that refusal now surfaces as the gateway's error; paid Zen and Go models remain available.
- Raised `@yao-pkg/pkg` SEA Brotli compression quality from `6` to `10` (`patches/@yao-pkg__pkg@6.21.0.patch`) to shrink bundled Python runtime wheels below PyPI's 100 MB per-file limit without relaxing `scripts/build-python-release.py`'s size gate.
- Removed unsupported `node24-macos-x64` targets from the Python SDK runtime, `ssh-helper`, CI workflows, `.gitlab-ci.yml`, `python/sdk-runtime/platforms.json`, and related tests/docs, with explicit errors referencing upstream Node.js SEA incompatibility (`nodejs/node#62893`, `nodejs/node#63181`).

### Changed
- Rewrote `CONTRIBUTING.md` and `CONTRIBUTING.zh.md` for NexCoreCode Harness, reflecting enabled GitHub Issues/Discussions and the MIT vs. `LicenseRef-NexCoreCode-1.1` licensing split in `LICENSING.md`.
- Updated `website/.vitepress/config.ts` GitHub social and edit links to point to `NexwestLedgerCoreCompanyLimited/nexcorecode-harness`.
- Updated `python/sdk/pyproject.toml` and `python/sdk-runtime/pyproject.toml` author and project URLs to Nexwest Ledger Core Company Limited and `https://nexcorecode.nexwlab.dev`.
- Updated Python README titles and descriptions (`python/README.md`, `python/sdk/README.md`, `python/sdk-runtime/README.md`, and their `.zh.md` counterparts) and `nexcorecode_harness_runtime` error text to reference NexCoreCode Harness.

### Added
- Added `SECURITY.md` documenting developer-preview status and GitHub private vulnerability reporting.
- Added `CODE_OF_CONDUCT.md` and `.github/CODEOWNERS`.
- Added this `CHANGELOG.md`.

### Changed (release naming)
- Renamed the npm/docs/desktop release family from `dsh` to `nexcorecode`, the release script from `release:dsh` to `release:nexcorecode`, the release workflow to `Release (nexcorecode)`, and the release tag prefix from `dsh-v*` to `nexcorecode-v*`.
- Historical upstream `dsh-v*` tags remain in git history for reference; new releases use `nexcorecode-v*`.

## nexcorecode-v0.2.2-rc.5

- Current developer-preview release tag pointing at the readiness and `nexcorecode` release-naming updates (baseline upstream snapshot tag was `dsh-v0.2.2-rc.5`).
- See commit history and `docs/upgrade-guide/v0.2.2-rc.5/` for the rebrand milestones (`M1`–`M3f`) carried at this version.
