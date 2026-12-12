---
description: "Signed NexCore Pack index, format 2: an Ed25519 envelope over the plugin market index plus Pack publisher, entitlement, price display, permissions, integrity and eval fields."
kind: "package-library"
---

# dsh-pack-index

English | [中文](README.zh.md)

## Summary

Library that reads the NexCore Pack index a Pack browser and the `nexcore pack` command will list Packs from. The index file is a signed envelope: the index JSON as base64url bytes, an Ed25519 signature over exactly those bytes, and the id of the index key that made it; nothing inside is read until the signature checks against a key the caller trusts. The index itself is format 1 of [plugin-market-index](../plugin-market-index/README.md) plus Pack fields, and Pack permissions are checked by [pack-manifest](../pack-manifest/README.md). This package is NexCoreCode code under the NexCoreCode License 1.0 (`LicenseRef-NexCoreCode-1.0`); see [LICENSING.md](../../../LICENSING.md).

## Table of Contents

- [Use this package](#use-this-package)
- [API](#api)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

It is a library, not a service or plugin: no `ctx` and no registrations. A caller fetches the index file, passes its text with the index keys it trusts, and lists Packs only from an accepted result:

```ts
import { isPaidListing, readSignedPackIndex, type PackIndexPlugin, type TrustedIndexKey } from '@nexcorecode/harness-pack-index'

declare const text: string
declare const indexUrl: string
declare const trustedKeys: readonly TrustedIndexKey[]
declare function show(plugin: PackIndexPlugin, paid: boolean): void

const result = readSignedPackIndex(text, { trustedKeys, indexUrl })
if (!result.ok) throw new Error(`${result.reason}: ${result.message}`)
for (const plugin of result.index.plugins) show(plugin, isPaidListing(plugin))
```

A rejection has one of six reasons: `too-large` (over 8 MiB of text), `malformed`, `unsupported-format`, `unknown-key`, `bad-signature` or `invalid-index`; an invalid index names the JSON path of the first problem, such as `$.plugins[0].versions[1].pack.permissions.filesystem`.

A plugin with a `pack` object is a Pack. Its `pack` holds the publisher (`id`, `name`, `verified`), the entitlement a license must grant when the Pack is paid, and a price string for display of at most 40 characters, allowed only beside an entitlement. Every version of a Pack then carries its own `pack` object with the permissions its manifest requests, an optional npm `sha512-` integrity value, and up to 32 eval results (provider, model, passed, total, Unix-second time). A plugin without `pack` is an ordinary format-1 plugin. Members neither format defines are dropped, but unknown members inside a `pack` object are rejected so a typo in a price or permission is never silently ignored.

The price is text to show; nothing here charges, and the entitlement gate in [pack-gate](../pack-gate/README.md) decides whether a paid Pack may load.

-----

<a id="api"></a>
## API

```ts
import { isPaidListing, parsePackIndex, readSignedPackIndex } from '@nexcorecode/harness-pack-index'
```

| Export | Role |
|---|---|
| `readSignedPackIndex(text, options)` | `PackIndexResult`: the verified index with the signing key id, or a rejection reason and message; throws `TypeError` only for a malformed trusted key. |
| `parsePackIndex(value, indexUrl)` | Validates an already verified index document; throws `MarketIndexError` or `PackIndexError`. |
| `isPaidListing(plugin)` | Whether a listed plugin is a Pack with an entitlement. |
| `PackIndexError` | Error with the JSON `path` and the violated rule. |
| `PACK_INDEX_FORMAT`, `MAX_PACK_INDEX_LENGTH` | 2, and 8 MiB of text. |
| `TrustedIndexKey`, `PackIndex`, `PackIndexPlugin`, `PackIndexVersion`, `PackListing`, `PackPublisher`, `PackVersionDetails`, `PackEvalResult`, `PackIndexResult`, `PackIndexRejectionReason` | Record types. |

<a id="model-experience"></a>
## Model Experience

None, as nothing in the product calls this package yet; the index reaches the user through a Pack list, not a model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **No consumer yet** — the `nexcore pack` command and a Pack browser are later work in the plan; until they exist no index is read.
- **No index keys or hosted index** — the owner has not created index signing keys or published an index, so callers have no key to trust and every index is rejected as `unknown-key`.
- **No signing tool** — this package only verifies; the tool that builds and signs an index belongs with the owner's key handling.
- **Integrity is not checked here** — the `integrity` value is carried for the installer, which compares it with the downloaded package.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
