---
kind: upgrade-guide
description: "Plugin and profile manifests use the `nexcore` key in `package.json` and `engines.nexcore`; the legacy `dsh` key and `engines.dsh` are still read."
---

# The `nexcore` manifest key in `package.json`

English | [中文](guide.zh.md)

## Change

The section of `package.json` that declares a bundle, a profile, or a Client package is now named `nexcore`, and the compatible-version range is `engines.nexcore`.

| Before | After |
|---|---|
| `dsh.bundle` | `nexcore.bundle` |
| `dsh.profile` | `nexcore.profile` |
| `dsh.client` | `nexcore.client` |
| `dsh.manifestVersion` | `nexcore.manifestVersion` |
| `engines.dsh` | `engines.nexcore` |

Readers use `nexcore` when it is present and fall back to `dsh` otherwise, so packages and profiles written for earlier releases keep working without a warning. A `package.json` that has both keys is read from `nexcore` only.

New profiles are written with `nexcore`. When the plugin manager or the Desktop app changes a profile that still has only the `dsh` key, it keeps writing that key, so the profile stays readable by earlier releases.

The generated plugin market index lists each version's range under both `engines.nexcore` and `engines.dsh`, so earlier releases still see the range. Plugin manager messages and errors now name `nexcore.bundle` and `engines.nexcore`.

This change affects authors of plugin bundles, Client packages, and profiles, and scripts that read or edit these sections.

## Migration

1. In each bundle or Client package you publish, rename the `dsh` key in `package.json` to `nexcore`, and rename `engines.dsh` to `engines.nexcore`. Keep `dsh` and `engines.dsh` only while you still support hosts released before this change.
2. Profiles need no change. To move a profile to the new key, rename `dsh` to `nexcore` in its `package.json` while no `nexcore` command is running for it.
3. Update scripts that read `package.json.dsh` or `engines.dsh` to read `nexcore` first and fall back to `dsh`.
4. Start a profile and confirm that its bundles load as before, then confirm that this command prints nothing from the packages you changed:

   ```sh
   grep -rnE '"dsh"[[:space:]]*:' <changed package.json files>
   ```
