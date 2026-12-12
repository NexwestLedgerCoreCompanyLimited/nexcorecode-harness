---
description: "NexCore Pack manifest format 1: the nexcore-pack.json types, validation that names every invalid field, and the permission check for upgrades."
kind: "package-library"
---

# dsh-pack-manifest

English | [中文](README.zh.md)

## Summary

Library that defines format 1 of `nexcore-pack.json`, the manifest of a NexCore Pack, and validates it. Validation reports every invalid or unknown field by its path in one pass, so a Pack author can fix them all at once. `widenedPermissions` tells a loader whether an upgrade asks for more than the user consented to. The Pack loader in [the open-core milestones](../../../plans/nexcorecode-open-core.md) is its first consumer; nothing in the shipped product calls it yet. This package is NexCoreCode code under the NexCoreCode License 1.1 (`LicenseRef-NexCoreCode-1.1`); see [LICENSING.md](../../../LICENSING.md).

## Table of Contents

- [Use this package](#use-this-package)
- [API](#api)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

It is a library, not a service or plugin: no `ctx`, no registrations, no state, no I/O. The caller reads the manifest file and passes its text to `parsePackManifestJson`, or passes an already parsed value to `validatePackManifest`.

A manifest sits at the root of a Pack package as `nexcore-pack.json`:

```json
{
  "format": 1,
  "name": "@nexcorecode/pack-design",
  "version": "0.1.0",
  "title": "Design studio",
  "license": { "spdx": "LicenseRef-NexCore-Commercial", "entitlement": "pack-design" },
  "engines": { "nexcore": ">=0.3 <1" },
  "requires": { "model": { "toolCalling": "required", "vision": "preferred", "minContextTokens": 64000 } },
  "permissions": { "filesystem": "workspace-write", "network": ["fonts.googleapis.com"], "secrets": [] },
  "components": { "engine": ["./engine/index.js"], "tools": ["./tools/*.tool.js"], "skills": ["./skills/design-landing-page"] },
  "config": "./config.schema.json"
}
```

| Field | Rule |
|---|---|
| `format` | Required; `1`. |
| `name`, `version` | Required; an npm package name and an exact SemVer version. |
| `title`, `description` | `title` is required, at most 80 characters; `description` is optional, at most 500. |
| `license.spdx` | Required; an SPDX expression or `LicenseRef-` identifier for the Pack's own license. |
| `license.entitlement` | Optional; a lowercase id such as `pack-design`. A Pack that declares one is a paid Pack (`isPaidPack`), and the loader asks for that entitlement before mounting it. |
| `engines.nexcore` | Optional; a SemVer range of compatible NexCoreCode versions. |
| `requires.model` | Optional; `toolCalling` and `vision` are `required` or `preferred`, `minContextTokens` a positive whole number. |
| `permissions.filesystem` | Required; `none`, `read-only`, `workspace-write` or `full-access`. |
| `permissions.network` | Optional, empty when omitted; lowercase host names, or `*.host` for every subdomain of a host, with no scheme, port, path or IP address. |
| `permissions.secrets` | Optional, empty when omitted; uppercase secret names such as `OPENAI_API_KEY`. |
| `components` | Required, with at least one of `engine`, `tools`, `skills`, `agents`, `artifactTypes`, `ui` (non-empty lists) or `hooks`, `mcp`, `evals` (one path each). |
| `config` | Optional; the path of the Pack's configuration JSON Schema. |

Every path starts with `./` and stays inside the Pack: no `..`, `\`, `**` or empty segment. List components may use `*` inside a path segment; single-path fields may not. Unknown fields fail at every level, so a misspelled field never passes silently. Validation does not resolve paths on disk, compare `engines.nexcore` with the running version or check an entitlement; those belong to the loader.

When a newer version of an installed Pack arrives, call `widenedPermissions(consented, next.permissions)`. An empty list means the upgrade needs no new consent. Otherwise each line names one added permission, such as `filesystem: from read-only to workspace-write` or `network: cdn.example.org`. A host that an earlier `*.` pattern already covers is not listed.

-----

<a id="api"></a>
## API

```ts
import { parsePackManifestJson, validatePackManifest, widenedPermissions } from '@nexcorecode/harness-pack-manifest'
```

| Export | Role |
|---|---|
| `parsePackManifestJson(text)` | `PackManifestResult` for the file's text; a size or JSON error is one issue at the empty path. |
| `validatePackManifest(value)` | `PackManifestResult` for a parsed value: the manifest, or every issue with its path and message. |
| `isPaidPack(manifest)` | Whether the manifest declares `license.entitlement`. |
| `validatePackPermissions(value, path?)` | The `permissions` rules alone, with issue paths under `path`, for a Pack index that lists a version's permissions. |
| `isEntitlementId(value)` | Whether a value is an entitlement id a manifest accepts. |
| `widenedPermissions(previous, next)` | Readable lines for each permission that `next` adds to `previous`. |
| `PACK_MANIFEST_FORMAT`, `PACK_MANIFEST_FILE`, `MAX_PACK_MANIFEST_LENGTH` | `1`, `nexcore-pack.json`, and 256 Ki UTF-16 code units, checked before parsing. |
| `PackManifest`, `PackLicense`, `PackRequirements`, `PackModelRequirements`, `PackPermissions`, `PackComponents`, `PackManifestIssue`, `PackManifestResult`, `FilesystemAccess`, `ModelNeed` | Record types. |

<a id="model-experience"></a>
## Model Experience

None, as nothing in the product calls this package yet; a manifest error will reach the Pack author or the user through the Pack loader and the `nexcore pack` command, not a model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **No consumer yet** — the Pack loader and `nexcore pack validate` are later open-core milestones; until then no manifest is read.
- **No JSON Schema file** — editors cannot yet complete or check `nexcore-pack.json`; a generated schema can follow once the format settles.
- **Format 1 only** — fields from the plan's sketch that are not settled, such as phase policies in skill front matter and a health check, are not part of the format yet and fail as unknown fields.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
