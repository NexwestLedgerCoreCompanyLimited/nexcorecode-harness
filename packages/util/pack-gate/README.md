---
description: "Entitlement gate a Pack loader runs before mounting a NexCore Pack: free Packs pass, paid Packs need an installed, signed license that grants their entitlement."
kind: "package-library"
---

# dsh-pack-gate

English | [中文](README.zh.md)

## Summary

Library that decides whether a NexCore Pack may be mounted. A free Pack passes without reading anything, so the free core never needs an account. A paid Pack passes only when a license file in the NexCoreCode home is signed by a trusted issuer key and grants the entitlement its manifest declares; otherwise the refusal says what was wrong with each license file and where to put one. It builds on [pack-entitlement](../pack-entitlement/README.md) and [pack-manifest](../pack-manifest/README.md). This package is NexCoreCode code under the NexCoreCode License 1.1 (`LicenseRef-NexCoreCode-1.1`); see [LICENSING.md](../../../LICENSING.md).

## Table of Contents

- [Use this package](#use-this-package)
- [API](#api)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

It is a library, not a service or plugin: no `ctx` and no registrations. A Pack loader calls `gatePack` with a validated manifest after it checks the Pack's signature and version range and before it mounts any component, and stops when the decision is not `allowed`:

```ts
import type { TrustedKey } from '@nexcorecode/harness-pack-entitlement'
import { gatePack } from '@nexcorecode/harness-pack-gate'
import type { PackManifest } from '@nexcorecode/harness-pack-manifest'

declare const manifest: PackManifest
declare const trustedKeys: readonly TrustedKey[]
declare const logger: { warn(message: string): void }

const decision = await gatePack(manifest, { trustedKeys })
if (!decision.allowed) throw new Error(decision.message)
if (decision.paid && decision.warning) logger.warn(decision.warning)
```

License files live in `data/pack-gate/licenses/` under the NexCoreCode home, `~/.nexcore/data/pack-gate/licenses/` by default. Only `*.json` files are read, in name order, at most 256 of them; a file that is too large or cannot be read is reported as rejected and the others are still checked. A missing directory means no license is installed.

The caller passes the issuer keys it trusts. An empty list refuses every paid Pack, which is the safe state until the owner publishes issuer keys. A license that expired less than 7 days ago still allows its Pack and returns a warning with the date the grace period ends; `graceMs` and `clockSkewMs` override the defaults.

Messages name paths as the user sees them, such as `$NEXCORE_HOME/data/pack-gate/licenses`, never as an absolute machine path.

-----

<a id="api"></a>
## API

```ts
import { gatePack, readInstalledLicenses } from '@nexcorecode/harness-pack-gate'
```

| Export | Role |
|---|---|
| `gatePack(manifest, options)` | `PackGateDecision`: allowed for a free Pack; allowed with the license id, and a warning in grace, for an entitled paid Pack; refused with a message otherwise. |
| `readInstalledLicenses(options)` | Every installed license file with its verdict, for a status command. |
| `packLicenseDirectory(home?)` | Absolute license directory, not created. |
| `packLicenseDirectoryDisplay(home?, env?)` | The same directory as the user sees it. |
| `PACK_LICENSE_DIR_SEGMENTS`, `LICENSE_FILE_EXTENSION`, `MAX_LICENSE_FILES` | `pack-gate/licenses` under the `data` category, `.json`, and 256. |
| `DEFAULT_GRACE_MS`, `DEFAULT_CLOCK_SKEW_MS` | 7 days and 5 minutes. |
| `LicenseDirectoryOptions`, `InstalledLicense`, `PackGateDecision` | Record types. |

<a id="model-experience"></a>
## Model Experience

None, as nothing in the product calls this package yet; a refusal will reach the user through the Pack loader, not a model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **No consumer yet** — the Pack loader that mounts Pack components is later work in the plan; until it exists no Pack is gated.
- **No issuer keys** — the owner has not published issuer keys, so callers have none to trust and every paid Pack is refused.
- **No online refresh or revocation** — licenses are verified offline only; refreshing a license before its grace period ends and checking a revocation list belong to the license server.
- **Licenses are installed by hand** — `nexcore pack license import` and `license status` come with the `nexcore pack` command.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
