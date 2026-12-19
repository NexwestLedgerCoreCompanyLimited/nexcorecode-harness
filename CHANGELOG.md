# Changelog

All notable changes for `NexwestLedgerCoreCompanyLimited/nexcorecode-harness` are recorded here.

## Unreleased

### Fixed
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

## dsh-v0.2.2-rc.5

- Baseline developer-preview tag (`9c2670d3`) present in the repository prior to the readiness changes above.
- See commit history and `docs/upgrade-guide/v0.2.2-rc.5/` for the rebrand milestones (`M1`–`M3f`) carried at this version.
