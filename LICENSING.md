# Licensing

NexCoreCode Harness is built on DeepSeek Harness. This repository holds code under more than one license, and this file says which license covers which file.

## Summary

| Code | License | Use and modify in your own work | Sell, make money from it, or launch a competing product |
|---|---|---|---|
| Code that came from DeepSeek Harness, including later changes to those files | MIT, see [LICENSE](LICENSE) | Yes | Yes, MIT allows it |
| Vendored packages under `vendor/` and other third-party code | Each package's own license, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | As that license allows | As that license allows |
| NexCoreCode code, as defined in [Which files are NexCoreCode code](#which-files-are-nexcorecode-code) | NexCoreCode License 1.1 (`LicenseRef-NexCoreCode-1.1`), see [licenses/NexCoreCode-1.1.md](licenses/NexCoreCode-1.1.md) | Yes, for personal or non-commercial use by an individual, and for a 30-day evaluation; use by a company or for commercial work needs a commercial license | No, unless Nexwest Ledger Core Company Limited grants a commercial license |
| Paid NexCore Packs and hosted NexCoreCode services | Separate commercial terms; they are not in this repository | As those terms allow | No |

The NexCoreCode name and logo are covered by the [trademark policy](TRADEMARKS.md), whichever license covers the file they appear in.

## Which files are NexCoreCode code

A file is NexCoreCode code, licensed under `LicenseRef-NexCoreCode-1.1`, when at least one of these holds:

1. The file carries the comment `SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1` in its first lines.
2. The file belongs to a package whose `package.json` or Python project metadata declares the license `LicenseRef-NexCoreCode-1.1`.
3. The file is in a directory listed in [NexCoreCode directories](#nexcorecode-directories).

Every other file is covered by the MIT license in [LICENSE](LICENSE), unless a license file in its own directory or package says otherwise.

### NexCoreCode directories

- `plans/`

## Changes to DeepSeek Harness files

A file that came from DeepSeek Harness stays under the MIT license after NexCoreCode changes it, including the changes that rename DeepSeek Harness to NexCoreCode Harness. MIT requires its copyright and permission notice to stay with that code, and one license per file keeps the terms clear. To put a new or redesigned feature under the NexCoreCode License, add it as a new file or package that carries a NexCoreCode marker, such as a new plugin, instead of editing a DeepSeek Harness file.

## What the NexCoreCode License allows

- If you are an individual, you may use, copy and modify NexCoreCode code for your own personal use or for any other non-commercial purpose.
- A company or other organization may evaluate the software for up to 30 days, only to decide whether to obtain a commercial license.
- You own what you make with the software, such as code, documents and designs. The licensor claims no rights in it.
- You may give unmodified copies to others free of charge, with the NexCoreCode name, every notice and the license text.
- You may write, use and sell your own Packs, plugins and integrations that follow the published formats and interfaces.

## What the NexCoreCode License does not allow

Without a commercial license from Nexwest Ledger Core Company Limited, you may not:

- use NexCoreCode code in or for a company, government or other organization, beyond the 30-day evaluation;
- use it for any commercial purpose, including to produce paid work, client work or work for a business;
- sell NexCoreCode code, or make money from it as a product or service, including as a hosted service;
- launch a competing product from it, free or paid, including a renamed or rebranded copy;
- give a modified copy to anyone else, except to contribute it back;
- remove or work around a license or entitlement check.

The full terms in [licenses/NexCoreCode-1.1.md](licenses/NexCoreCode-1.1.md) take precedence over this summary.

## What the MIT license still allows

The MIT license keeps applying to the DeepSeek Harness code in this repository. Anyone may use, modify, sell and build competing products on that code, whether they take it from this repository or from the upstream DeepSeek Harness project. The NexCoreCode License restricts only NexCoreCode code. A competing product built from MIT code still may not use the NexCoreCode name or logo, as the [trademark policy](TRADEMARKS.md) says.

## Earlier versions

Before 2026-12-11, NexCoreCode code in this repository was offered under the Sustainable Use License 1.0 (`SUL-1.0`). A copy obtained under those terms keeps them; versions from 2026-12-11 used the [NexCoreCode License 1.0](licenses/NexCoreCode-1.0.md), which also allowed use for internal business purposes and selling paid work made with the software. On 2026-12-12 the NexCoreCode License 1.1 replaced it; a copy obtained before that date keeps the 1.0 terms.

## Source-available, not open source

The NexCoreCode License limits commercial use, so it does not meet the Open Source Initiative's definition of open source. Describe NexCoreCode code as source-available. The MIT-licensed parts of this repository remain open source.

## Pack SDK and third-party Packs

The NexCore Pack SDK, the Pack manifest schema and the Pack index format are NexCoreCode code. The NexCoreCode License lets anyone write, use and sell their own Packs that follow those formats, and include the published interface definitions they need. A Pack written by a third party is licensed under the terms its author chooses.

## Contributions

Contributions to MIT-licensed files are accepted under the MIT license. Contributions to NexCoreCode files need a contributor license agreement with Nexwest Ledger Core Company Limited, which is not yet available, so those files do not accept outside contributions yet.

## Commercial licenses

To sell NexCoreCode code or offer it as a commercial service, contact Nexwest Ledger Core Company Limited through its GitHub account, NexwestLedgerCoreCompanyLimited, for a commercial license.
