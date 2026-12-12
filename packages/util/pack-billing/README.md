---
description: "Provider-neutral billing seam for paid NexCore Packs: checks a provider's checkout link and the signed license it delivers, with an in-memory test provider and no live provider."
kind: "package-library"
---

# dsh-pack-billing

English | [中文](README.zh.md)

## Summary

Library between NexCoreCode and the merchant of record that sells paid NexCore Packs. A provider creates a checkout link for one entitlement and, once the buyer pays, delivers a signed license file; this package checks both before they reach the user. The link must be plain `https` on an allowed host and unexpired. The license must verify against a trusted issuer key, be active, name the buyer and grant the entitlement bought. It builds on [pack-entitlement](../pack-entitlement/README.md) and [pack-manifest](../pack-manifest/README.md). This package is NexCoreCode code under the NexCoreCode License 1.0 (`LicenseRef-NexCoreCode-1.0`); see [LICENSING.md](../../../LICENSING.md).

## Table of Contents

- [Use this package](#use-this-package)
- [API](#api)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

It is a library, not a service or plugin: no `ctx` and no registrations. A provider implements `BillingProvider`; the caller goes through `startCheckout` and `collectLicense` instead of calling the provider directly:

```ts
import { collectLicense, startCheckout, type BillingProvider } from '@nexcorecode/harness-pack-billing'
import type { TrustedKey } from '@nexcorecode/harness-pack-entitlement'
import { DEFAULT_CLOCK_SKEW_MS, DEFAULT_GRACE_MS } from '@nexcorecode/harness-pack-gate'

declare const provider: BillingProvider
declare const licensee: string
declare const allowedHosts: readonly string[]
declare const trustedKeys: readonly TrustedKey[]
declare function saveLicense(text: string): Promise<void>

const link = await startCheckout(provider, { entitlement: 'pack-design', licensee }, { allowedHosts })
// The buyer pays at link.url, then:
const result = await collectLicense(provider, link.checkoutId, { entitlement: 'pack-design', licensee }, {
  trustedKeys, now: new Date(), graceMs: DEFAULT_GRACE_MS, clockSkewMs: DEFAULT_CLOCK_SKEW_MS,
})
if (result.status === 'delivered') await saveLicense(result.licenseText)
```

`collectLicense` returns `pending` until the provider has a license, so a caller can ask again later. Every provider call is aborted after 15 seconds unless `timeoutMs` says otherwise, and a provider error is reported as a `BillingError` that names the provider. The saved text is what `nexcore pack license import` and [pack-gate](../pack-gate/README.md) read.

`src/testing.ts` exports `createFakeBillingProvider`, an in-memory provider for tests. It charges nothing and contacts no one: a test calls `pay` or `fail` on a checkout, and the fake signs a license with a key the test generates.

-----

<a id="api"></a>
## API

```ts
import { collectLicense, startCheckout } from '@nexcorecode/harness-pack-billing'
```

| Export | Role |
|---|---|
| `startCheckout(provider, request, options)` | Checks the request, asks the provider for a checkout, and returns the link only when it is `https` on an allowed host and not expired. |
| `collectLicense(provider, checkoutId, request, options)` | `pending`, or the delivered license text and payload once it verifies, is active, and matches the licensee and entitlement. |
| `BillingError` | Thrown with a message for each refusal, provider failure and timeout. |
| `DEFAULT_PROVIDER_TIMEOUT_MS` | 15 seconds. |
| `BillingProvider`, `CheckoutRequest`, `CheckoutLink`, `LicenseDelivery`, `ProviderCallOptions`, `CollectedLicense` | Interface and record types. |

<a id="model-experience"></a>
## Model Experience

None, as nothing in the product calls this package yet; a checkout link and a license reach the user through a command or a page, not a model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **No live provider** — the merchant of record is the owner's decision, so only the test provider exists; a real provider comes after that decision.
- **No prices** — prices are set by the owner with the merchant of record and are not part of this package.
- **No webhook** — a caller asks for the license again until it is delivered; a provider's payment notification is later work with the live provider.
- **No consumer yet** — `nexcore pack` does not start a checkout yet.
- **No issuer keys** — until the owner publishes issuer keys, a caller has none to trust and every delivered license is refused.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
