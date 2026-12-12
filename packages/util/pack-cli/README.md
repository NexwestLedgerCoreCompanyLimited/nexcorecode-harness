---
description: "The nexcore pack command: list NexCore Packs from a signed index, install and remove them through the plugin installer, and import and inspect Pack license files."
kind: "package-library"
---

# dsh-pack-cli

English | [中文](README.zh.md)

## Summary

Library behind `nexcore pack`. It lists Packs from a signed [Pack index](../pack-index/README.md), installs an exact version into a profile after showing the permissions it asks for, removes a Pack, and imports and inspects the license files that [pack-gate](../pack-gate/README.md) checks. The [CLI](../../../apps/cli/README.md) wires it to the terminal, this build's trusted keys and the `nexcore plugin` installer. This package is NexCoreCode code under the NexCoreCode License 1.1 (`LicenseRef-NexCoreCode-1.1`); see [LICENSING.md](../../../LICENSING.md).

## Table of Contents

- [Use this package](#use-this-package)
- [API](#api)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

It is a library, not a service or plugin: no `ctx` and no registrations. The commands are:

```text
nexcore pack list --index <file>
nexcore pack install <name>[@<version>] --index <file> --profile <name> [--yes]
nexcore pack remove <name> --profile <name>
nexcore pack license import <file>
nexcore pack license status
```

`list` prints each Pack's latest version, publisher, price display and, for a paid Pack, whether an installed license grants its entitlement. Plain plugins in the index are left out.

`install` picks the newest version, or the one named after `@`, and refuses a paid Pack without a license that grants its entitlement before anything else. It then prints the permissions the version asks for and installs nothing unless `--yes` is given, so consent is always explicit. The installer receives the exact spec from the index; the CLI runs it as `nexcore plugin --profile <name> add <spec>`.

`license import` copies a license file into `data/pack-gate/licenses/` under the NexCoreCode home with owner-only permissions, names it after a hash of its content so importing twice is harmless, and prints its verdict. It refuses a file that is not a license envelope, but imports one it cannot verify yet, because the issuer key may arrive with a later build. `license status` prints every installed file with its verdict.

Exit codes are 0 on success, 1 on a refusal or failure, and 2 on a usage error.

-----

<a id="api"></a>
## API

```ts
import { NEXCORE_INDEX_KEYS, NEXCORE_ISSUER_KEYS, runPackCommand } from '@nexcorecode/harness-pack-cli'
```

| Export | Role |
|---|---|
| `runPackCommand(args, context)` | Runs one command and returns its exit code; never throws for a bad argument or file. |
| `NEXCORE_INDEX_KEYS`, `NEXCORE_ISSUER_KEYS` | The index keys and license issuer keys this build trusts; both empty until the owner creates them. |
| `PackCommandContext` | Output functions, trusted keys, the installer, and optional home, environment, clock and working directory. |
| `PackInstaller` | `install(target, profile)` and `remove(name, profile)`, each returning an exit code. |

<a id="model-experience"></a>
## Model Experience

None, as the command prints to the user's terminal and sends no model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **No trusted keys yet** — both key lists are empty until the owner creates the index and issuer key pairs, so every index is refused as `unknown-key` and no license can be active.
- **Local index files only** — `--index` takes a file path; fetching a hosted index waits for the owner to publish one. Icons in a local index must be absolute `https` URLs, because a file has no web origin.
- **Integrity is not compared** — the index's `integrity` value is not yet checked against the downloaded package; pnpm's own registry checks still apply.
- **No Pack loader yet** — an installed Pack is an ordinary profile package until the Pack loader mounts its components and calls the gate.
- **No interactive consent** — permissions are shown and accepted with `--yes`; an upgrade prompt that lists only widened permissions belongs with the loader.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
