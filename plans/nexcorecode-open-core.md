# NexCoreCode open-core milestones

This plan turns the [open-core business model](nexcorecode-harness.md#12-open-core-business-model) and roadmap phases P1 and P3 into milestones that can be built and tested in this repository. The business model, prices and licensing policy stay in [nexcorecode-harness.md](nexcorecode-harness.md); this file holds the order of work, what each milestone delivers and which steps wait for the owner.

## Ground rules

- The free core is never gated. Only a paid Pack that declares an entitlement can be refused, and the refusal names the Pack, the entitlement and how to fix it.
- New NexCoreCode code goes into new packages licensed under the NexCoreCode License 1.1 (`LicenseRef-NexCoreCode-1.1`), as [LICENSING.md](../LICENSING.md) describes. That includes the Pack SDK, the Pack manifest schema and the Pack index format; the license lets third parties write and sell their own Packs that follow those formats.
- Nothing in this repository spends money, opens accounts with payment providers or package registries, publishes packages, or states public prices. Those steps are listed under [Owner decisions and actions](#owner-decisions-and-actions) and happen only after the owner says yes.

## Milestones

| Id | Milestone | Roadmap | Status |
|---|---|---|---|
| OC1 | Entitlement verifier: `@nexcorecode/harness-pack-entitlement` verifies signed license files offline (Ed25519 over the payload bytes), applies a grace period after expiry, and builds the refusal message | P1 | Done on 2026-12-11, not yet consumed |
| OC2 | Pack manifest schema: `@nexcorecode/harness-pack-manifest` defines `nexcore-pack.json` format 1 with components, permissions and the optional `license.entitlement` field, validates it field by field, and reports which permissions an upgrade widens | P1 | Done on 2026-12-11, not yet consumed |
| OC3 | Pack loader gate: `@nexcorecode/harness-pack-gate` reads installed license files from `data/pack-gate/licenses/` in the NexCoreCode home, verifies them with OC1 and refuses a paid Pack without an entitlement before mounting it (acceptance A3) | P1 | Done on 2026-12-11 as a library; the Pack loader that mounts components will call it |
| OC4 | Signed Pack index, format 2: `@nexcorecode/harness-pack-index` verifies an Ed25519 envelope against trusted index keys, then validates format 1 of the plugin market index plus publisher, permissions, price display, entitlement id, integrity and eval results | P1 | Done on 2026-12-11 as a library; waits for owner-held index keys and a hosted index |
| OC5 | `nexcore pack` CLI: list, install, remove, and `license import` and `license status` for license files, in `@nexcorecode/harness-pack-cli` and wired into `apps/cli` | P1 | Done on 2026-12-11 for local index files; fetching a hosted index waits for the owner to publish one |
| OC6 | Billing integration seam: a provider-neutral interface for checkout links and license delivery, with a test double and no live provider | P3 | Done on 2026-12-11 as `pack-billing` with a test provider; a live provider waits for the merchant-of-record decision |
| OC7 | License server and hosted services (Sync, Publish, Gateway) | P3 | Outside this repository under commercial terms; this repository only holds their client sides |

Each milestone gets its own branch and draft pull request, with tests in the package and a README in English and Chinese.

## Owner decisions and actions

These are prepared in the repository but need the owner's yes before anything happens outside it:

- **Merchant of record**: Paddle, Lemon Squeezy, or Stripe with tax handling. Confirm that the provider accepts a Thailand-registered seller and handles Thai VAT. Opening the account and accepting its terms are the owner's steps.
- **Prices**: the plan's prices are hypotheses. Publishing any price on a website, index or store waits for the owner.
- **Issuer keys**: the Ed25519 key pair that signs licenses. The owner creates and holds the private key; only the public key goes into the product.
- **Publishing**: publishing `@nexcorecode/*` packages to npm, Python packages to PyPI, or a Pack index, and creating the GitHub organization or domain.
- **Contracts**: the contributor license agreement and the commercial EULA for paid Packs, before launch.
