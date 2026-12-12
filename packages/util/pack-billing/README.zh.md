---
description: "付费 NexCore Pack 的与提供方无关的计费接缝：检查提供方的结账链接及其交付的已签名许可证，附带内存测试提供方，不含真实提供方。"
kind: "package-library"
---

# dsh-pack-billing

[English](README.md) | 中文

## 概述

位于 NexCoreCode 与销售付费 NexCore Pack 的记录商家之间的库。提供方为某一项权益创建结账链接，买家付款后交付已签名的许可证文件；本包在它们到达用户之前检查这两者。链接必须是允许主机上的普通 `https` 链接且未过期。许可证必须能用受信任的签发方密钥校验、处于有效状态、以买家为被许可方，并授予所购买的权益。它基于 [pack-entitlement](../pack-entitlement/README.zh.md) 和 [pack-manifest](../pack-manifest/README.zh.md)。本包属于 NexCoreCode 代码，采用 NexCoreCode License 1.0（`LicenseRef-NexCoreCode-1.0`）许可；见 [LICENSING.md](../../../LICENSING.md)。

## 目录

- [使用本包](#use-this-package)
- [API](#api)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

它是库，不是服务或插件：没有 `ctx`，也没有注册。提供方实现 `BillingProvider`；调用方通过 `startCheckout` 和 `collectLicense` 使用它，而不是直接调用提供方：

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

在提供方拿出许可证之前，`collectLicense` 返回 `pending`，调用方可以稍后再问。除非 `timeoutMs` 另有设定，每次提供方调用在 15 秒后中止；提供方的错误以带有提供方名称的 `BillingError` 报告。保存的文本正是 `nexcore pack license import` 和 [pack-gate](../pack-gate/README.zh.md) 读取的内容。

`src/testing.ts` 导出 `createFakeBillingProvider`，一个用于测试的内存提供方。它不收费，也不联系任何人：测试对某个结账调用 `pay` 或 `fail`，假提供方再用测试生成的密钥签发许可证。

-----

<a id="api"></a>
## API

```ts
import { collectLicense, startCheckout } from '@nexcorecode/harness-pack-billing'
```

| 导出 | 作用 |
|---|---|
| `startCheckout(provider, request, options)` | 检查请求，向提供方请求结账，仅当链接是允许主机上的 `https` 链接且未过期时才返回。 |
| `collectLicense(provider, checkoutId, request, options)` | `pending`，或在许可证通过校验、处于有效状态、且被许可方和权益都匹配后，返回交付的许可证文本和内容。 |
| `BillingError` | 每次拒绝、提供方失败和超时时抛出，并带有说明。 |
| `DEFAULT_PROVIDER_TIMEOUT_MS` | 15 秒。 |
| `BillingProvider`、`CheckoutRequest`、`CheckoutLink`、`LicenseDelivery`、`ProviderCallOptions`、`CollectedLicense` | 接口和记录类型。 |

<a id="model-experience"></a>
## 模型体验

无，因为产品中还没有任何代码调用本包；结账链接和许可证通过命令或页面到达用户，而不是模型请求。

#### KV Cache 影响

无；本包既不组装也不发送提供方请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **没有真实提供方** — 记录商家由所有者决定，因此目前只有测试提供方；真实提供方在该决定之后加入。
- **没有价格** — 价格由所有者与记录商家确定，不属于本包。
- **没有 webhook** — 调用方会反复请求许可证直到交付；提供方的付款通知是接入真实提供方时的后续工作。
- **尚无使用方** — `nexcore pack` 还不会发起结账。
- **没有签发方密钥** — 在所有者发布签发方密钥之前，调用方没有可信任的密钥，所有交付的许可证都会被拒绝。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
