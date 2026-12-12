---
description: "Offline verification of signed NexCore Pack license files and the entitlement decision a Pack loader makes from them."
kind: "package-library"
---

# dsh-pack-entitlement

English | [中文](README.zh.md)

## Summary

Library without runtime dependencies that verifies signed license files for paid NexCore Packs offline and decides whether a Pack's entitlement is granted. It implements the entitlement rule of the [open-core plan](../../../plans/nexcorecode-harness.md#12-open-core-business-model): a signed license file verified offline, a grace period after expiry, a loud and actionable refusal, and no gate on the free core. The Pack loader planned in [the open-core milestones](../../../plans/nexcorecode-open-core.md) is its first consumer; nothing in the shipped product calls it yet. This package is NexCoreCode code under the NexCoreCode License 1.1 (`LicenseRef-NexCoreCode-1.1`); see [LICENSING.md](../../../LICENSING.md).

## Table of Contents

- [Use this package](#use-this-package)
- [API](#api)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

It is a library, not a service or plugin: no `ctx`, no registrations, no state, no I/O. The caller reads license files and supplies the trusted issuer keys, the clock and the two policy windows; none of them has a default.

A license file is a JSON object with four members:

```json
{ "format": 1, "keyId": "nexcore-2026", "payload": "<base64url JSON>", "signature": "<base64url Ed25519>" }
```

The payload decodes to `licenseId`, `licensee`, `entitlements` (unique, non-empty strings), `issuedAt` and `expiresAt` (ISO 8601 date-times with a zone). The signature covers the decoded payload bytes exactly, so key order and whitespace inside the payload do not matter to verification. Unknown payload members are ignored.

Pass each file's text to `verifyLicenseFile`. It checks the size, the JSON shape, the format, the issuer key, the signature, the payload and then the dates, and returns one verdict:

| Verdict | When |
|---|---|
| `active` | Before `expiresAt`. |
| `grace` | From `expiresAt` until `graceMs` later; the entitlements still count, and `graceEndsAt` says until when. |
| `expired` | After the grace period. |
| `rejected` | The file is too large, malformed, in another format, signed by an untrusted key, signed wrongly, or issued more than `clockSkewMs` in the future. `reason` and `detail` say which. |

A bad license file never throws. An invalid trusted key, clock or policy window throws `TypeError`, because that is a caller bug.

Then pass all verdicts to `decideEntitlement` with the Pack's name, the entitlement it declares and one remedy sentence. An `active` license wins over one in `grace`. A refusal message names the Pack, the entitlement and what was wrong with each license file, then the remedy, for example: `@nexcorecode/pack-design needs the "pack-design" entitlement, but license lic_001 expired on 2027-01-01T00:00:00.000Z. Install a license that includes it.`

-----

<a id="api"></a>
## API

```ts
import { decideEntitlement, verifyLicenseFile } from '@nexcorecode/harness-pack-entitlement'
```

| Export | Role |
|---|---|
| `verifyLicenseFile(text, options)` | `LicenseVerdict` for one license file. |
| `decideEntitlement(verdicts, request)` | `EntitlementDecision`: granted with the license id and whether it is in grace, or refused with a message. |
| `LICENSE_FILE_FORMAT` | The format this package reads, `1`. |
| `MAX_LICENSE_FILE_LENGTH` | Largest accepted file text, 64 Ki UTF-16 code units, checked before parsing. |
| `LicensePayload`, `TrustedKey`, `VerifyLicenseOptions`, `LicenseVerdict`, `LicenseRejectionReason`, `EntitlementDecision` | Record types. |

<a id="model-experience"></a>
## Model Experience

None, as nothing in the product calls this package yet; a refusal will reach the user through the Pack loader, not a model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **No consumer yet** — the Pack loader that reads installed license files and calls `decideEntitlement` is a later open-core milestone; until then no Pack is gated.
- **No online refresh or revocation** — the plan refreshes licenses online from a license server; this package only verifies files offline, so a revoked license stays valid until it expires and its grace period ends.
- **No issuing** — signing licenses belongs to the license server, which runs under commercial terms outside this repository.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
