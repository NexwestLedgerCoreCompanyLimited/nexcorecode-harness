# NexCoreCode rebrand plan

The owner chose a full rename (R1, R2 and R3 in [nexcorecode-harness.md](nexcorecode-harness.md#13-rebrand-plan)) and accepts that upstream merges become harder. This plan holds the rename mapping, the identifiers that must not change, the milestones and the checks. All work happens on the `claude/project-thread-sn2ok3` branch; nothing is published to npm or PyPI.

## Acceptance criteria

- **B1** After each milestone, `pnpm install --frozen-lockfile`, `pnpm run build`, `typecheck`, `lint`, `hygiene`, `doc-sync`, `test` and `test:snapshot` pass, and the TypeScript and Python SDK expected outputs match.
- **B2** `SESSION_FORMAT_VERSION`, event types and discriminators do not change, and no file under the frozen paths in [Kept as is](#kept-as-is) changes.
- **B3** A session recorded before the rename, with the old plugin names, still migrates, loads and resumes; a regression test covers it.
- **B4** Every externally perceptible change has an upgrade guide entry.
- **B5** The rename script is idempotent: a second run changes nothing, and running it on an upstream release reproduces the rename.

## Current footprint

Measured on the `master` head of 2026-11-18.

| Identifier | Count | Notes |
|---|---|---|
| `@deepseek-ai/` scope | 52,815 references in 8,103 tracked files | 415 of the 434 workspace packages use the scope: 398 `@deepseek-ai/dsh-*`, the `@deepseek-ai/dsh` CLI package, the vendored Cordis packages, cosmokit and schemastery, the native addon packages and the website |
| Unscoped `dsh-*` names | 11,713 references, 1,933 distinct names | Release tags such as `dsh-v0.2.2`, CSS classes, resource names, skill names and short package names in prose |
| "DeepSeek Harness" | 739 references in 313 files | Product name in README, website, desktop app and docs |
| Other identities | | CLI `dsh`, home directory `~/.dsh`, `DSH_HOME` and other `DSH_*` variables, desktop identifier `com.deepseek.harness`, Python distributions `deepseek-harness-sdk` and `deepseek-harness-runtime-bin` |
| External `@deepseek-ai/libreoffice-kit*` | 6 packages at 0.2.3 | Published to npm by DeepSeek; not part of this workspace |

## Rename mapping

| From | To | Milestone |
|---|---|---|
| `@deepseek-ai/dsh-<name>` | `@nexcorecode/harness-<name>` | M1 |
| `@deepseek-ai/dsh` (CLI package) | `@nexcorecode/harness` | M1 |
| Other `@deepseek-ai/<name>` workspace packages | `@nexcorecode/<name>` | M1 |
| Escaped forms of the scope in regular expressions, URLs and pnpm store paths | The same mapping | M1 |
| Product name "DeepSeek Harness" | "NexCoreCode Harness", or "NexCoreCode" where space is short | M2 |
| CLI `dsh` | `nexcore`, with `dsh` kept as an alias for one release | M2a, M2d |
| Icons, desktop product name, window titles, about dialog, README and website | The NexCoreCode logo and name | M2 |
| `~/.dsh`, `DSH_HOME` and other `DSH_*` variables | `~/.nexcore`, `NEXCORE_HOME`, `NEXCORE_*`; the old names are read as a fallback with a warning | M3 |
| `com.deepseek.harness` and other desktop app identifiers | `com.nexcorecode.harness` | M3 |
| Python `deepseek-harness-sdk`, `deepseek-harness-runtime-bin` and `deepseek_harness*` modules | `nexcorecode-harness-sdk`, `nexcorecode-harness-runtime-bin` and `nexcorecode_harness*` | M3 |

Package names use `harness-` instead of `dsh-` because `dsh` abbreviates DeepSeek Harness, and NexCoreCode-Engine-Artifacts already publishes `@nexcorecode/core`, `@nexcorecode/mcp`, `@nexcorecode/tools` and other short names, so dropping the prefix would collide with them.

## Kept as is

- `LICENSE` with DeepSeek's copyright and permission notice, and "built on DeepSeek Harness" attribution.
- DeepSeek as a model provider: `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, the `deepseek-official` provider, DeepSeek model names and the DeepSeek account integration.
- The external `@deepseek-ai/libreoffice-kit*` packages.
- Links to the upstream repository and its history, including issues, pull requests and release tags such as `dsh-v0.2.2`.
- Frozen generations: archived Agent Notes under `.agents/notes/archived/`, release and historical-format files under `docs/persistence-changes/`, the upgrade guides of released versions (every `docs/upgrade-guide/v<version>/` directory except the root `package.json` version's), historical session fixtures that a `snapshot.yml` pins to a `sessionFormat.version`, and the `packages/session/session-format-v*-to-v*` migrations, which must keep matching the names that old sessions recorded.
- The Session format: event types, discriminators and `SESSION_FORMAT_VERSION`.
- Internal TypeScript identifiers such as `Dsh*` and internal unscoped `dsh-` names, unless a later milestone shows one to users.
- The `dsh://` protocol and the `dsh-profile/<profile>` User-Agent token, which third-party plugins and servers read. The plugin manifest keys moved to `nexcore` in M3e, and readers still accept `dsh`.
- The release tooling's `--dsh-version` flag and `release:dsh` scripts.
- The dependency catalog (`scripts/dependency-catalog/`, its generator and `docs/dependency-catalog.json`), which records the npm resolution of the published `@deepseek-ai/dsh` package. It changes when `@nexcorecode/harness` is published.

## Persisted package names

The M1 audit found that Session format v4, the current version, records no package name as an identifier. Sessions in formats v0 to v3 record the plugin that produced a message in `source.plugin`, for example `@deepseek-ai/dsh-system-prompt`, and the v3-to-v4 migration maps that name to the `runtime-context` source. Sessions recorded before the rename therefore keep loading without an alias table, as long as the migrations and the frozen fixtures keep the old names:

- The rename script keeps `@deepseek-ai/dsh-system-prompt` inside `packages/session/session-format-v*-to-v*`, and keeps the plugin name of every recorded plugin message source (`kind: 'plugin', plugin: '@deepseek-ai/…'`) in any file.
- Session fixtures of an earlier format generation (`*.v<N>.jsonl` below the current version, and v0 `session[.<n>].jsonl` files) and the fixtures of scenarios that a `snapshot.yml` pins keep their text.
- The tests of `session-format-v2-to-v3` and `session-format-v3-to-v4` cover B3 and pass after the rename (923 tests).

## Rename script

`scripts/nexcore-rename.ts` applies the mapping to tracked text files, and `scripts/nexcore-rename.spec.ts` covers each rule.

- It renames the plain spelling, the escaped spellings in regular expressions and JSON, Windows paths, split path segments such as `join('node_modules', '@deepseek-ai', 'dsh-core')`, the dashed spelling of npm tarballs and heading slugs (`deepseek-ai-dsh-core`), and the joined spelling that Markdown anchors use (`deepseek-aidsh-core`).
- It skips the paths in [Kept as is](#kept-as-is), the `plans/` directory, the licensing files and this rename's own upgrade guide, and it renames no files or directories, because workspace directories do not contain the scope.
- It renames `pnpm-lock.yaml`, `THIRD_PARTY_NOTICES.md` and the generated catalogs in place; the generators' `--check` modes confirm the result.
- The `no-unknown-casts` and `empty-catch` gates key their recorded allowances by a fingerprint of the finding's syntax tokens, so a renamed string inside a finding changes its fingerprint. The script moves each such allowance to the new fingerprint, and the recorded counts stay the same. The Cordis root gate needs no move, because its fingerprints hold no package name.
- In Markdown, it renames the `dsh` command to `nexcore` where a code span or fenced code block invokes it with a launcher argument (`dsh web`, `pnpm dsh --profile headless`), and where a code span that holds only `dsh` is followed by a word that names the command (`` the `dsh` CLI ``, `` `dsh` 命令 ``). In fenced code it narrows the padding before an aligned `#` comment by the added width. It keeps prose, manifest keys, test inputs and expected outputs, snapshot text, vendored files, the Python and Desktop documents, and the command's own upgrade guide.
- In every text file outside vendored, Python and Desktop paths, it renames the launcher's output prefixes `dsh:`, `dsh web:` and `dsh <word>:` to `nexcore` where a quote, backtick, regular-expression delimiter, anchor or alternation, escaped newline, template expression or another prefix such as `Error: ` opens them, and at the start of a line of a `.txt` expected output. Manifest keys such as `dsh: { bundle }` and `engines: { dsh: range }` follow `{`, `,` or indentation and stay. It also renames quoted startup labels such as `'dsh web'`, the two runtime messages that name `dsh web`, and, in source files, the `'dsh'` diagnostic prefix that callers pass to the app-boot functions listed in `PREFIX_PARAMETER_FUNCTIONS`, the `NAME` and `BIN_NAME` constants and the `binName` defaults.
- It renames the product name "DeepSeek Harness" to "NexCoreCode Harness" and the `DSH` abbreviation to "NexCoreCode" in Markdown prose outside fenced code, code spans and link destinations, in the top-level `description` of every `package.json`, and in website sources. `DSH_` variables, identifiers and paths, "built on DeepSeek Harness" and the upstream citation title keep their spelling. It skips DeepSeek's brand guidelines and contribution policy, the hand-edited root READMEs, generated Markdown and the Chinese counterparts of generated English files, whose generator owns their text, and the snapshot, Python, Desktop, official brand artwork, vendored, test and model-context paths, which later milestones own.
- It writes nothing until every file and inventory has passed its checks. It is idempotent, and `--check` exits non-zero while anything is left to rename.

To repeat the rename, for example after an upstream merge:

1. Check that `npx tsx scripts/verify-translation-pairing.ts` passes.
2. Run `node --experimental-strip-types scripts/nexcore-rename.ts`.
3. Re-record the translation pairs that the rename changed on both sides with `npx tsx scripts/verify-translation-pairing.ts --write --all`. Step 1 makes this safe, because every pair was consistent before the rename.
4. Run `pnpm install --frozen-lockfile` and the B1 checks. `@nexcorecode/harness-` is four characters longer than `@deepseek-ai/dsh-`, so `lint` can report a line over the 140-character limit; wrap it by hand.

Steps 2 and 3 on the M1 base commit reproduce the M1 tree in every file except one test line in `scripts/release/families.spec.ts` that step 4 wrapped.

The command rule needs hand fixes that a re-run does not repeat: Chinese sentences that open with the command (`` `dsh` 是… ``), and lines in which the rule renamed one mention and left a bare `` `dsh` `` beside it. After a re-run, `npx tsx scripts/verify-translation-pairing.ts` reports a pair that changed on one side only.

The product-name rule needs hand work that a re-run does not repeat: the root `README.md` and `README.zh.md` are written by hand; two sentences that set the product against DeepSeek are reworded, in the translation style samples and in the upstream-skills note; `scripts/project-doc-site.spec.ts` expects the renamed home-page title; and the package descriptions change two generated outputs, `pnpm run gen-plugin-packages` and the translation-prompt snapshot (`vitest run scripts/translation-prompt.expected.spec.ts --update=all`).

The output-prefix rule needs one hand fix: the JSDoc of `WebEntryUrl.label` in `packages/host/webserver/src/index.ts` names the `nexcore web` prefix. A new app-boot function that takes the diagnostic prefix needs an entry in `PREFIX_PARAMETER_FUNCTIONS`; after a re-run, `git grep -nE "\('dsh'"` lists the calls that still pass `'dsh'`.

Some names are split or derived where the script cannot see them: a scope directory listed apart from its `dsh-` entries, a sort order that put `@deepseek-ai/` before other scopes, regular expressions such as `/^dsh-/` that strip a prefix from a package segment, and the `.oxlintrc.json` fingerprints that `scripts/lint-rule-fingerprint.spec.ts` pins. The M1 `test` run found each of these; after a re-run, the B1 `test` run finds any new one. The `test` run does not load `*.e2e.ts` files, and one of them, `apps/cli/tests/desktop-host.e2e.ts`, wrote its stubs to `@nexcorecode/dsh-app-boot` and `@nexcorecode/dsh`; it now writes them to the renamed package directories.

## Milestones

**M1 Package scope.**

1. Audit the readers that compare persisted plugin names. Done: no alias table is needed.
2. Write the rename script and its spec. Done.
3. Run it on the whole repository, including the scope constant in `scripts/rescope-vendor.ts` so later vendor syncs produce the new scope. Done: 55,668 replacements in 7,541 files.
4. Re-record the translation pairs and check the generated files. Done for 536 pairs and every generated file, except the third-party notices check, which needs the full install.
5. Run the B1 checks on the owner's MacBook Air (see [Check environments](#check-environments)); refresh current-generation snapshots and SDK expected outputs where the plugin names appear. Done on 2026-12-10: install, build, typecheck, lint, doc-sync, `test:snapshot` and `test:expected` pass; `hygiene` and `rescope-vendor:check` report only the upstream residue; `test` fails 21 of 60,226 tests. The rename caused 17: tests that split or sorted names, the fingerprint pins, and the default-product isolation gate, which stopped rejecting the kit's platform engines once `@deepseek-ai/` was no longer the workspace scope. A search for the same pattern found two display-name helpers that still stripped only `dsh-`: the plugin manager's list order and the live-share plugin labels. All are fixed. Of the other four, `spawn-runner.spec.ts` read the host's `NoDefaultCurrentDirectoryInExePath`, which the agent environment sets, and now passes its own; `operator-connect.host.spec.ts` passed when re-run with the other failing files; two tests timed out under load and pass alone.
6. Add an upgrade guide entry for the package names and for `cordis.yml` profiles that name plugins by package. Done: [package-scope-nexcorecode](../docs/upgrade-guide/v0.2.2-rc.5/package-scope-nexcorecode/guide.md).

**M2 Surface.** Each step keeps the B1 checks green on its own:

- **M2a Command.** `@nexcorecode/harness` installs `nexcore` and keeps `dsh` as an alias for one release, and the root `package.json` adds `pnpm nexcore` beside `pnpm dsh`. Help and usage lines, the command hints in errors and in the Web UI's eight locales, the TypeScript SDK launcher, the generated CLI help and the documented invocations name `nexcore`. The upgrade guide is [nexcore-command](../docs/upgrade-guide/v0.2.2-rc.5/nexcore-command/guide.md).
- **M2a-2 Output prefixes.** The `dsh:` and `dsh web:` prefixes on standard error and startup output, the browser-authentication 401 text, the headless stderr contract in its README, `scripts/publish-npm-baseline.ts` and `snapshots/session/headless.snapshot.ts`, with the nexcore-command guide updated to match. Done on 2026-12-10 through the output-prefix rule of the rename script: 275 replacements in 83 files, including the diagnostic prefix that the CLI, the Desktop host and the WebWorker runtime pass to app-boot. The Desktop app's own `dsh desktop:` prefix stays for M2d and the Python runtime's message for M3.
- **M2b-1 Product name in documentation.** Done on 2026-12-10 through the product-name rule of the rename script: 1,220 replacements in 460 Markdown files, package descriptions and website sources, the hand-written root READMEs, and 170 re-recorded translation pairs. The README states that NexCoreCode Harness is built on DeepSeek Harness and is not endorsed by DeepSeek, that the npm package is not published yet, and that the project has no public community channels yet. `CONTRIBUTING.md`, the website's DeepSeek wordmark and its links to the upstream repository wait for owner decisions and M2c.
- **M2b-2 Product name in UI copy.** Done on 2026-12-11 through the UI-copy rule of the rename script: 633 replacements in 41 files, covering the string literals of the packages' locale dictionaries in all eight languages and of eleven listed sources of user-visible messages, such as SDK client errors, MCP OAuth pages and the CLI plugin errors. German compounds such as "DSH-Version" become "NexCoreCode-Version". Copy that a model receives, under keys that name a prompt, stays for M2e, and the 24 strings under `settingsSignedOutTitle`, `settingsSignedOutDescription` and `onboardingCreditDescription` keep their wording because they describe DeepSeek's own account and credit service. The Desktop app's locales stay for M2d. 58 test and expected-output files that mirror the copy were updated, by the same replacements or by re-recording the file snapshots. In the cloud sandbox, the full test run fails no test that does not also fail without this change, or that fails when re-run alone.
- **M2b-3 Remaining prose.** "DSH" in code comments and JSDoc, and 137 bare `` `dsh` `` code spans in 90 Markdown files that the command rule covers and left after M2a. Each mention needs a decision, so this step is reviewed by hand. The Markdown half is done on 2026-12-11: 115 code spans in 82 files that name the command, a launched process, a profile or the shipped base now read `nexcore`. Spans that name the `dsh` manifest key, `engines.dsh`, the `dsh://` scheme in Info.plist, or the Python runtime wheel's `dsh` command stay for M3, as do archived Agent Notes and the upgrade guides. The comments and JSDoc half is done on 2026-12-11: 175 mentions of "DSH" in the comments and JSDoc of 98 TypeScript and JavaScript files now read "NexCoreCode", and each file's tokens outside comments are unchanged. String literals, model-facing copy and the vendored, Python and Desktop sources keep "DSH" for M2e, M3d and M2d. The rename script now also skips the `nexcore-home` upgrade guide, which describes the legacy `dsh` names on purpose.
- **M2c Brand assets.** Icons, favicons, window titles and the about dialog from the NexCoreCode logo. Part 1 done on 2026-12-11 from the owner's logo: the mark is traced to a vector path (potrace, 99.7% overlap with the source), the Desktop tile SVGs and the Web and website favicons draw that path in place of the whale, and the Desktop PNGs, the Windows tray icon, the Web install icons and the uninstaller sidebar are rendered from them. Part 2 done the same day at the owner's request: `FISH_LOGO_PATH` (sidebar mark and new-session hero) draws the traced mark, the hero's hover swim morph is removed, and the pixel whale on the blank home is removed with its frame atlas and tests. Still open: the running-whale tail in the chat, the TUI welcome art, the DeepSeek wordmark beside the sidebar mark in `official` builds, a simplified glyph for 16 to 24 pixel icons, a NexCoreCode wordmark for the installer brand images, the Desktop welcome brand and the website wordmark. Part 3 done on 2026-12-12: the Desktop app's menus, tray, quit and startup-failure dialogs, welcome screen text and About panel name "NexCoreCode Harness" in all eight locales; the Electron app name, install paths, protocol name and userData directory stay, so existing installs keep their settings and data.
- **M2d Desktop.** The command that the Desktop app installs, its shim, the command manager and the "Manage dsh Command…" menu in every locale. Done on 2026-12-11 by hand, because the rename script skips Desktop paths: the runtime ships `nexcore` and keeps `dsh` as an alias launcher for one release, the command manager installs `/usr/local/bin/nexcore` on macOS and checks `nexcore.cmd` on Windows, each command name keeps its own ownership receipt and backups so a `/usr/local/bin/dsh` link from an earlier release stays intact, the menu reads "Manage nexcore Command…" in all eight locales, and the `dsh desktop:` diagnostic prefix becomes `nexcore desktop:`. The nexcore-command guide covers the Desktop change. The Electron binary name, `app.asar/dsh`, the `dsh-app://` scheme and the PowerShell function and registry names belong to M2c and M3. Removing the legacy `dsh` link belongs to the release that drops the alias.
- **M2e Model-visible wording.** The system prompt, the harness development context and tool text that name DSH. Changing prompt text changes model requests, so the affected snapshots need a re-recording with a DeepSeek API key, or a reviewed refresh where replay allows it.

**M3 Identity.** Home directory and environment variables with fallback to the old names, desktop app identifiers, Python distribution and module names, and an upgrade guide entry for each.

- **M3a Home directory.** The default home becomes `~/.nexcore` and `NEXCORE_HOME` overrides it, read before the legacy `DSH_HOME`. While only `~/.dsh` exists the default falls back to it and the launcher prints a one-line notice on standard error for profile and plugin commands; nothing is moved. `DSH_HOME` stays a silent alias for this release, because suites, snapshots and the headless stderr contract set it; a later release warns and then removes it. The TypeScript and Python SDK launchers set both variables, the Python SDK and runtime command accept `NEXCORE_HOME`, and the Vitest setup clears an ambient `NEXCORE_HOME` so suites that set `DSH_HOME` stay hermetic. The upgrade guide is [nexcore-home](../docs/upgrade-guide/v0.2.2-rc.5/nexcore-home/guide.md). Agent shells still receive `DSH_HOME`; `NEXCORE_*` names for the other variables wait for M3b.
- **M3b Other variables.** Done on 2026-12-11: `NEXCORE_AGENTS_HOME` is read before the legacy `DSH_AGENTS_HOME`, and the `nexcore` command copies ten `NEXCORE_*` launch options that people set themselves, such as `NEXCORE_PERMISSION_MODE` and the telemetry and web provider options, onto their `DSH_*` names before the profile starts, so plugins keep reading the `DSH_*` names. A set `NEXCORE_*` value wins over its `DSH_*` name, as `NEXCORE_HOME` does. The Vitest setup clears every ambient `NEXCORE_*` variable. Variables that agent shells receive, handshake, build and test variables, and the names that only the Python runtime reads stay `DSH_*` for M2e and M3d. The upgrade guide is [nexcore-env](../docs/upgrade-guide/v0.2.2-rc.5/nexcore-env/guide.md).
- **M3c Desktop identifiers.** Done on 2026-12-11: the local and unsigned build identifier, the development build prefix, the packaging examples' release identifier `com.deepseek.dsh`, the qualification and installer-test identifiers, and the Computer Use helper's bundle identifier now read `com.nexcorecode.harness`, and the uninstall guide lists the new preference and cache paths and the `~/.nexcore` home. The release build still takes its identifier from the owner's `DSH_DESKTOP_APP_ID`, so an existing `.env.macos` or `.env.windows` keeps the old value until the owner changes it. The product name `DeepSeek Harness`, which names the log directory, and the helper's `DSH Computer Use` name stay for M2c. The upgrade guide is [nexcore-desktop-id](../docs/upgrade-guide/v0.2.2-rc.5/nexcore-desktop-id/guide.md).
- **M3d Python names.** Done on 2026-12-11: the distributions `deepseek-harness-sdk` and `deepseek-harness-runtime-bin` are now `nexcorecode-harness-sdk` and `nexcorecode-harness-runtime-bin`, the modules `deepseek_harness` and `deepseek_harness_runtime` are now `nexcorecode_harness` and `nexcorecode_harness_runtime`, and the runtime wheel installs a `nexcore` console command and keeps `dsh` as an alias. The wheel paths in CI, the lock file and the third-party notices follow. The runtime executables `deepseek-harness-sdk-runtime-*`, the `deepseek-harness-runtime.json` resource, the `DSH_RUNTIME_*`, `DSH_RESOURCE_CACHE` and `DSH_OFFICE_SIDECAR` variables, the SDK's `DeepSeek Harness` wording and the `x-deepseek-harness-*` wire headers stay for later steps. Publishing the new names to PyPI is the owner's step. The upgrade guide is [nexcore-python](../docs/upgrade-guide/v0.2.2-rc.5/nexcore-python/guide.md).
- **M3d-2 Runtime file names.** Done on 2026-12-11: the runtime executables `deepseek-harness-sdk-runtime-*` are now `nexcorecode-harness-sdk-runtime-*`, the bundled `deepseek-harness-runtime.json` resource is now `nexcorecode-harness-runtime.json`, and the default resource cache moved from `~/.cache/deepseek-harness/resources` to `~/.cache/nexcorecode-harness/resources`. The SDK protocol's `serverInfo.name` value `deepseek-harness-sdk-runtime` stays, because clients compare it. The `DSH_RUNTIME_*`, `DSH_RESOURCE_CACHE` and `DSH_OFFICE_SIDECAR` variables, the SDK's `DeepSeek Harness` wording and the `x-deepseek-harness-*` wire headers stay for later steps. The [nexcore-python](../docs/upgrade-guide/v0.2.2-rc.5/nexcore-python/guide.md) upgrade guide covers the change.

- **M3e Manifest key.** Done on 2026-12-13: every workspace `package.json` declares its profile, bundle and client sections under `nexcore` and its engine range under `engines.nexcore`. Every reader takes `nexcore` first and falls back to `dsh`, so third-party plugins that still declare `dsh` keep loading, and a write keeps the key that the manifest already uses. The plugin market generator writes both `engines.nexcore` and `engines.dsh`, so clients from earlier releases still see the range. The upgrade guide is [nexcore-manifest-key](../docs/upgrade-guide/v0.2.2-rc.5/nexcore-manifest-key/guide.md).
- **M3f SDK class names.** Done on 2026-12-13: the TypeScript and Python SDKs export `NexCoreCodeHarness` and `NexCoreCodeHarnessOptions` (`NexCoreCodeHarnessConfig` in Python), and keep `DeepSeekHarness`, `DeepSeekHarnessOptions` and `DeepSeekHarnessConfig` as deprecated aliases. SDK comments, docstrings and error messages name "NexCoreCode Harness". Pull request 30 adds its upgrade guide, `nexcore-sdk-names`.
- **Owner decisions still open.** The Desktop product name `DeepSeek Harness` and the `deepseek-harness-*` artifact names, which name the update channel and the user-data paths; the model-visible wording of M2e, which needs snapshot re-recording with an API key; the M2c artwork that is still open; publishing to npm and PyPI; and the release signing keys.

## Risks

| Risk | Mitigation |
|---|---|
| A change across 8,000 files is hard to review | Review the script, its mapping and its skip list instead of each line; one commit per milestone; `--check` shows that nothing was missed |
| Every upstream release needs the rename before it merges | Run the script on the upstream release first; record the merge procedure in an Agent Note |
| Old sessions stop resuming because their plugin names changed | The migrations and frozen fixtures keep the old names; the migration tests cover B3 |
| Prompt wording changes in M2 need re-recorded snapshots | Ask the owner for a DeepSeek API key for recording, or keep model-visible wording for a later milestone |
| `@nexcorecode` on npm, the name and the trademark are not yet secured | Confirm npm scope ownership and run the trademark check before publishing (plan section 13) |

## Check environments

Long runs, including `build`, `lint` and the full test suites, run on the owner's MacBook Air, because the cloud sandbox cannot run them completely:

- It blocks `cdn.sheetjs.com`, so `pnpm install` fails on `xlsx`. The cloud install leaves out `@nexcorecode/harness-client-ui-sidebar-documentpreview` and therefore `pdfjs-dist`, and the checks that load that package fail there.
- `pnpm run lint` runs out of memory.
- Tests that start workers or subprocesses on built `lib/` output need `build:artifacts` first.

`pnpm run rescope-vendor:check` reports residue in `apps/web/tests/client-config-sync.e2e.ts`, where line 13 names `vendor/schemastery`. The M1 base commit reports the same residue, so it comes from upstream and is not part of this rename.

## Recovery

Nothing is published while this work stays on the branch. Each milestone is its own commit series, so `git revert` undoes one milestone without touching the others. The mapping lives only in the rename script; to choose a different package prefix, revert M1 and run the script again with the new mapping.
