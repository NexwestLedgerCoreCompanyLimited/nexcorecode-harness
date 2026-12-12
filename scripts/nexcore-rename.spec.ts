// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
import { describe, expect, it } from 'vitest'
import {
  isCommandSkippedPath,
  isOutputSkippedPath,
  isProductSkippedPath,
  isSkippedPath,
  isUiCopySkippedPath,
  moveAllowances,
  moveFingerprints,
  renameCommandInMarkdown,
  renameOutputPrefixes,
  renameProductName,
  renameText,
  renameUiCopy,
  type RenameContext,
} from './nexcore-rename.ts'
import { findUnknownCasts } from './verify-no-unknown-casts.ts'

const context: RenameContext = {
  sessionFormatVersion: 4,
  pinnedScenarios: new Set(['snapshots/session/pinned']),
  version: '0.2.2-rc.5',
}

function renamed(text: string, file = 'packages/example/src/index.ts'): string {
  return renameText(file, text).text
}

describe('nexcore-rename scope spellings', () => {
  it('renames dsh packages to harness packages and other packages to the new scope', () => {
    expect(renamed("import { x } from '@deepseek-ai/dsh-core'")).toBe("import { x } from '@nexcorecode/harness-core'")
    expect(renamed('"@deepseek-ai/dsh": "workspace:*"')).toBe('"@nexcorecode/harness": "workspace:*"')
    expect(renamed('`@deepseek-ai/dsh-*` packages')).toBe('`@nexcorecode/harness-*` packages')
    expect(renamed("'@deepseek-ai/cordis-plugin-loader'")).toBe("'@nexcorecode/cordis-plugin-loader'")
    expect(renamed('the `@deepseek-ai` scope')).toBe('the `@nexcorecode` scope')
  })

  it('renames regular-expression, URL-encoded, Windows-path and split path-segment spellings', () => {
    expect(renamed(String.raw`/^@deepseek-ai\/dsh-typert-protocol\//`)).toBe(String.raw`/^@nexcorecode\/harness-typert-protocol\//`)
    expect(renamed(String.raw`/^@deepseek-ai\//`)).toBe(String.raw`/^@nexcorecode\//`)
    expect(renamed(String.raw`'@deepseek-ai\\/dsh-core'`)).toBe(String.raw`'@nexcorecode\\/harness-core'`)
    expect(renamed(String.raw`'@deepseek-ai\\/cordis'`)).toBe(String.raw`'@nexcorecode\\/cordis'`)
    expect(renamed(String.raw`node_modules\@deepseek-ai\dsh-desktop`)).toBe(String.raw`node_modules\@nexcorecode\harness-desktop`)
    expect(renamed(String.raw`'node_modules\\@deepseek-ai\\dsh-desktop'`)).toBe(String.raw`'node_modules\\@nexcorecode\\harness-desktop'`)
    expect(renamed("join('node_modules', '@deepseek-ai', 'dsh-tool-bash')")).toBe("join('node_modules', '@nexcorecode', 'harness-tool-bash')")
    expect(renamed('join(root, "@deepseek-ai", "dsh")')).toBe('join(root, "@nexcorecode", "harness")')
    expect(renamed("join(root, '@deepseek-ai'), { recursive: true }")).toBe("join(root, '@nexcorecode'), { recursive: true }")
    expect(renamed('`${url}@deepseek-ai%2fdsh-private-thing`')).toBe('`${url}@nexcorecode%2fharness-private-thing`')
    expect(renamed('@deepseek-ai%2Fcordis')).toBe('@nexcorecode%2Fcordis')
  })

  it('renames dashed slugs and tarball names', () => {
    expect(renamed('#roles-and-policies-deepseek-ai-dsh-api-remote-access')).toBe('#roles-and-policies-nexcorecode-harness-api-remote-access')
    expect(renamed('deepseek-ai-dsh-probe-1.2.3.tgz')).toBe('nexcorecode-harness-probe-1.2.3.tgz')
    expect(renamed('deepseek-ai-node-addon-system')).toBe('nexcorecode-node-addon-system')
    expect(renamed('tool-catalog.zh.md#deepseek-aidsh-tool-ralph')).toBe('tool-catalog.zh.md#nexcorecodeharness-tool-ralph')
    expect(renamed('#deepseek-aicordis')).toBe('#nexcorecodecordis')
  })

  it('keeps the external libreoffice-kit packages in every spelling', () => {
    for (const text of [
      "'@deepseek-ai/libreoffice-kit-wasm'",
      "join('node_modules', '@deepseek-ai', 'libreoffice-kit')",
      String.raw`'@deepseek-ai\\libreoffice-kit-win32-x64'`,
      'office / "node_modules/@deepseek-ai").glob("libreoffice-kit-*/prebuilds.json")',
      'office / "node_modules" / "@deepseek-ai" / "libreoffice-kit-wasm" / "assets"',
      'office / "node_modules/@deepseek-ai" / ("libreoffice-kit-darwin-arm64" if wasm else "libreoffice-kit-wasm")',
    ]) expect(renamed(text)).toBe(text)
    expect(renamed('office / "node_modules/@deepseek-ai").glob("dsh-*")')).toBe('office / "node_modules/@nexcorecode").glob("dsh-*")')
  })

  it('keeps plugin names inside recorded plugin message sources', () => {
    for (const text of [
      "source: { kind: 'plugin', plugin: '@deepseek-ai/dsh-system-prompt' }",
      '{"source":{"kind":"plugin","plugin":"@deepseek-ai/dsh-system-prompt"}}',
      String.raw`'{\"source\":{\"kind\":\"plugin\",\"plugin\":\"@deepseek-ai/dsh-system-prompt\"}}'`,
      "kind: 'plugin',\n  plugin: '@deepseek-ai/dsh-goal'",
    ]) expect(renamed(text)).toBe(text)
    expect(renamed("metadata: { plugin: '@deepseek-ai/dsh-timeline' }")).toBe("metadata: { plugin: '@nexcorecode/harness-timeline' }")
  })

  it('keeps legacy plugin names only inside the Session format migrations', () => {
    const source = "import { x } from '@deepseek-ai/dsh-session'\nconst legacy = '@deepseek-ai/dsh-system-prompt'\n"
    expect(renamed(source, 'packages/session/session-format-v3-to-v4/src/sources.ts'))
      .toBe("import { x } from '@nexcorecode/harness-session'\nconst legacy = '@deepseek-ai/dsh-system-prompt'\n")
    expect(renamed(source)).toBe("import { x } from '@nexcorecode/harness-session'\nconst legacy = '@nexcorecode/harness-system-prompt'\n")
  })

  it('leaves other DeepSeek names unchanged', () => {
    for (const text of [
      'https://github.com/deepseek-ai/deepseek-harness/pull/1',
      'DEEPSEEK_API_KEY',
      'deepseek-official',
      'dsh-v0.2.2',
      'dsh plugin add',
    ]) expect(renamed(text)).toBe(text)
  })

  it('counts replacements and is idempotent', () => {
    const first = renameText('packages/example/src/index.ts', "'@deepseek-ai/dsh-core' '@deepseek-ai/cordis' deepseek-ai-dsh-core")
    expect(first.replacements).toBe(3)
    expect(renameText('packages/example/src/index.ts', first.text)).toEqual({ text: first.text, replacements: 0 })
  })
})

describe('nexcore-rename skipped paths', () => {
  it('skips frozen, licensing, plan and self-describing paths', () => {
    for (const file of [
      'LICENSE',
      'LICENSING.md',
      'licenses/NexCoreCode-1.1.md',
      'TRADEMARKS.md',
      'plans/nexcorecode-rebrand.md',
      '.agents/notes/archived/2026-01-01-old.md',
      'docs/persistence-changes/v3.schema.json',
      'scripts/nexcore-rename.ts',
      'scripts/nexcore-rename.spec.ts',
      'docs/upgrade-guide/v0.2.2-rc.5/package-scope-nexcorecode/guide.zh.md',
      'docs/upgrade-guide/v0.2.2-rc.5/nexcore-command/guide.md',
      'docs/upgrade-guide/v0.2.2-rc.5/nexcore-home/guide.zh.md',
      'scripts/dependency-catalog/package-lock.json',
      'scripts/gen-dependency-catalog.ts',
      'docs/dependency-catalog.json',
    ]) expect(isSkippedPath(file, context)).toBe(true)
  })

  it('skips Session fixtures of earlier generations and of pinned scenarios', () => {
    expect(isSkippedPath('snapshots/session/skill-load/session.jsonl', context)).toBe(true)
    expect(isSkippedPath('snapshots/session/skill-load/session.1.jsonl', context)).toBe(true)
    expect(isSkippedPath('snapshots/session/skill-load/session.v3.jsonl', context)).toBe(true)
    expect(isSkippedPath('snapshots/session/skill-load/session.2.v3.jsonl', context)).toBe(true)
    expect(isSkippedPath('snapshots/session/pinned/session.v4.jsonl', context)).toBe(true)
    expect(isSkippedPath('apps/web/tests/fixtures/links/session.v3.jsonl', context)).toBe(true)
    expect(isSkippedPath('apps/cli/tests/expected/inheritance/child.replay.v3.jsonl', context)).toBe(true)
  })

  it('skips the upgrade guides of released versions only', () => {
    expect(isSkippedPath('docs/upgrade-guide/v0.2.2-rc.4/forge-rate-limited-failure/guide.md', context)).toBe(true)
    expect(isSkippedPath('docs/upgrade-guide/v0.1.7-rc.2/schedule-optional-bundle/guide.zh.md', context)).toBe(true)
    expect(isSkippedPath('docs/upgrade-guide/v0.2.2-rc.5/package-scope/guide.md', context)).toBe(false)
  })

  it('renames current-generation fixtures and ordinary files', () => {
    expect(isSkippedPath('snapshots/session/skill-load/session.v4.jsonl', context)).toBe(false)
    expect(isSkippedPath('snapshots/session/skill-load/session.1.v4.jsonl', context)).toBe(false)
    expect(isSkippedPath('snapshots/session/skill-load/cordis.yml', context)).toBe(false)
    expect(isSkippedPath('apps/cli/tests/expected/inheritance/child.replay.v4.jsonl', context)).toBe(false)
    expect(isSkippedPath('packages/example/tests/fixtures/events.jsonl', context)).toBe(false)
    expect(isSkippedPath('packages/core/session/src/index.ts', context)).toBe(false)
  })
})

describe('nexcore-rename command in Markdown', () => {
  function command(text: string): string {
    return renameCommandInMarkdown(text).text
  }

  it('renames invocations inside code spans', () => {
    expect(command('Run `dsh web` or `dsh --profile headless "job"`.')).toBe('Run `nexcore web` or `nexcore --profile headless "job"`.')
    expect(command('From a checkout, `pnpm dsh <args...>` runs the source.')).toBe('From a checkout, `pnpm nexcore <args...>` runs the source.')
    expect(command('`dsh plugin --profile <name> add <package>`')).toBe('`nexcore plugin --profile <name> add <package>`')
    expect(command('`dsh [--profile] <name>` and `dsh …`')).toBe('`nexcore [--profile] <name>` and `nexcore …`')
  })

  it('renames a code span that names the command', () => {
    expect(command('The `dsh` command and the `dsh` CLI')).toBe('The `nexcore` command and the `nexcore` CLI')
    expect(command('`dsh` 命令与 `dsh` 启动器')).toBe('`nexcore` 命令与 `nexcore` 启动器')
  })

  it('keeps prose, output prefixes, manifest keys and other names', () => {
    for (const text of [
      'run dsh web from a shell',
      'the `dsh` key and a running `dsh`',
      '`dsh web:` and `dsh: reasoning:` and `dsh plugin-manager:`',
      '`engines.dsh`, `dsh.profile`, `release:dsh`, `$DSH_HOME` and `dsh-cmdline`',
      '`dsh webhook`',
    ]) expect(command(text)).toBe(text)
  })

  it('renames invocations in fenced code and keeps aligned comments aligned', () => {
    const before = [
      '```sh',
      'dsh --profile web --port 8080       # --port belongs to the web app',
      'dsh --help                          # the launcher help',
      'dsh --version # one space stays',
      '```',
      '',
      '```json',
      '"engines": { "dsh": "*" }',
      '```',
    ].join('\n')
    expect(command(before)).toBe([
      '```sh',
      'nexcore --profile web --port 8080   # --port belongs to the web app',
      'nexcore --help                      # the launcher help',
      'nexcore --version # one space stays',
      '```',
      '',
      '```json',
      '"engines": { "dsh": "*" }',
      '```',
    ].join('\n'))
  })

  it('closes a fence only on a matching marker', () => {
    const before = ['````md', '```sh', 'dsh web', '```', 'dsh tui', '````', 'dsh web'].join('\n')
    expect(command(before)).toBe(['````md', '```sh', 'nexcore web', '```', 'nexcore tui', '````', 'dsh web'].join('\n'))
  })

  it('counts replacements and is idempotent', () => {
    const first = renameCommandInMarkdown('`dsh web` and the `dsh` CLI\n```sh\ndsh --help\n```')
    expect(first.replacements).toBe(3)
    expect(renameCommandInMarkdown(first.text)).toEqual({ text: first.text, replacements: 0 })
  })
})

describe('nexcore-rename command paths', () => {
  it('skips every file that is not Markdown', () => {
    for (const file of ['apps/cli/src/args.ts', 'docs/cli-help.i18n.yaml', 'package.json']) expect(isCommandSkippedPath(file, context)).toBe(true)
  })

  it('skips frozen, test, snapshot, vendored, Python and Desktop Markdown', () => {
    for (const file of [
      '.agents/notes/archived/feature/2026-07-21-dsh-system-prompt-source-path.md',
      'docs/upgrade-guide/v0.2.2-rc.5/nexcore-command/guide.zh.md',
      'docs/upgrade-guide/v0.2.2-rc.4/forge-rate-limited-failure/guide.md',
      'snapshots/session/skill-load/README.md',
      'apps/web/tests/expected/plugin-manager/missing-bundle.expected.md',
      'packages/example/tests/fixtures/notes.md',
      'vendor/cordis/README.md',
      'python/README.md',
      'apps/desktop/README.md',
    ]) expect(isCommandSkippedPath(file, context)).toBe(true)
  })

  it('renames ordinary Markdown', () => {
    for (const file of ['apps/cli/README.zh.md', 'docs/user/guide/index.md', '.agents/skills/dsh-pre-push-checks/SKILL.md']) {
      expect(isCommandSkippedPath(file, context)).toBe(false)
    }
  })
})

describe('nexcore-rename output prefixes', () => {
  function prefixed(text: string, file = 'packages/example/src/index.ts'): string {
    return renameOutputPrefixes(file, text).text
  }

  it('renames prefixes that a string, template or regular expression opens', () => {
    expect(prefixed("process.stderr.write('dsh: warning: x')")).toBe("process.stderr.write('nexcore: warning: x')")
    expect(prefixed('write(`dsh: ${String(error)}\\n`)')).toBe('write(`nexcore: ${String(error)}\\n`)')
    expect(prefixed('"dsh plugin-manager: failed"')).toBe('"nexcore plugin-manager: failed"')
    expect(prefixed('`\\ndsh: warning: ${found}\\ndsh: it stays`')).toBe('`\\nnexcore: warning: ${found}\\nnexcore: it stays`')
    expect(prefixed('`${output}dsh: ${code}`')).toBe('`${output}nexcore: ${code}`')
    expect(prefixed(String.raw`/dsh web: (http:\/\/[^\s]+)/u`)).toBe(String.raw`/nexcore web: (http:\/\/[^\s]+)/u`)
    expect(prefixed('/^dsh: disabling/u and /(?:Full:|dsh: warning:)/u')).toBe('/^nexcore: disabling/u and /(?:Full:|nexcore: warning:)/u')
    expect(prefixed("'Error: dsh: '")).toBe("'Error: nexcore: '")
  })

  it('renames prefixes in code spans, quoted output and expected-output lines', () => {
    const markdown = 'apps/cli/README.md'
    expect(prefixed('under a `dsh: reasoning:` heading, keeps `dsh:` diagnostics and a `dsh web:` line', markdown))
      .toBe('under a `nexcore: reasoning:` heading, keeps `nexcore:` diagnostics and a `nexcore web:` line')
    expect(prefixed('- status: "原因: dsh: cannot resolve"', markdown)).toBe('- status: "原因: nexcore: cannot resolve"')
    expect(prefixed('dsh: reasoning:\nthought\ndsh: SERVER: failed\n', 'apps/cli/tests/expected/stderr.expected.txt'))
      .toBe('nexcore: reasoning:\nthought\nnexcore: SERVER: failed\n')
    expect(prefixed('dsh: reasoning:\n', 'apps/cli/tests/expected/stderr.expected.md')).toBe('dsh: reasoning:\n')
  })

  it('renames quoted startup labels and the runtime messages that name dsh web', () => {
    expect(prefixed("entries.push({ label: 'dsh web', url })")).toBe("entries.push({ label: 'nexcore web', url })")
    expect(prefixed('{ label: "dsh late" }')).toBe('{ label: "nexcore late" }')
    expect(prefixed("'dsh web authentication required; reopen the URL printed by dsh web.\\n'"))
      .toBe("'nexcore web authentication required; reopen the URL printed by nexcore web.\\n'")
    expect(prefixed('`because ${reason}; use the dsh web URL printed at startup`'))
      .toBe('`because ${reason}; use the nexcore web URL printed at startup`')
  })

  it('renames the diagnostic prefix that source files pass to app-boot', () => {
    expect(prefixed("readProfileManifest('dsh', dir).dsh?.profile")).toBe("readProfileManifest('nexcore', dir).dsh?.profile")
    expect(prefixed("loadProfileDirectory(\n  'dsh', dir, anchor)")).toBe("loadProfileDirectory(\n  'nexcore', dir, anchor)")
    expect(prefixed("reconcileProfilePatches(this.ownerContext[Context.root], patches, 'dsh', [id])"))
      .toBe("reconcileProfilePatches(this.ownerContext[Context.root], patches, 'nexcore', [id])")
    expect(prefixed("const NAME = 'dsh'\nconst BIN_NAME = 'dsh'\n  binName = 'dsh',"))
      .toBe("const NAME = 'nexcore'\nconst BIN_NAME = 'nexcore'\n  binName = 'nexcore',")
    expect(prefixed(' * @param binName Diagnostic prefix; defaults to `dsh`.')).toBe(' * @param binName Diagnostic prefix; defaults to `nexcore`.')
    expect(prefixed("readProfileManifest('dsh', dir)", 'docs/example.md')).toBe("readProfileManifest('dsh', dir)")
  })

  it('keeps manifest keys, other arguments, command names and prose', () => {
    for (const text of [
      "{ name: 'x', dsh: { bundle: {} } }, { engines: { dsh: range } }, function engines(dsh: unknown) {}",
      '"dsh": { "bundle": {} } and \'{"name":"core","dsh":{"bundle":{}}}\'',
      "Object.hasOwn(engines, 'dsh'); fields: ['name', 'dsh']; releaseFamily('dsh'); join(home, 'dsh')",
      "optional(object, 'dsh', path); bundle('dsh'); publishRelease('dsh', directory)",
      "[{ worktreePrefix: 'dsh:' }]; 'dsh://open'; `dsh-resource://x`; release:dsh; 'built dsh web'",
      '/** Spawn `dsh web` and wait. */ the framework under dsh: plugins',
    ]) expect(prefixed(text)).toBe(text)
  })

  it('counts replacements and is idempotent', () => {
    const first = renameOutputPrefixes('packages/example/src/index.ts', "write('dsh: x'); readProfileManifest('dsh', dir); label: 'dsh web'")
    expect(first.replacements).toBe(3)
    expect(renameOutputPrefixes('packages/example/src/index.ts', first.text)).toEqual({ text: first.text, replacements: 0 })
  })

  it('skips frozen, vendored, Python and Desktop paths', () => {
    for (const file of ['vendor/cordis/src/index.ts', 'python/sdk-runtime/src/cli.py', 'apps/desktop/src/main.ts', 'plans/x.md']) {
      expect(isOutputSkippedPath(file, context)).toBe(true)
    }
    for (const file of ['apps/desktop-host/src/index.ts', 'snapshots/session/headless.snapshot.ts', 'apps/cli/tests/expected/a.txt']) {
      expect(isOutputSkippedPath(file, context)).toBe(false)
    }
  })
})

describe('nexcore-rename product name', () => {
  function branded(text: string, file = 'docs/example.md'): string {
    return renameProductName(file, text).text
  }

  it('renames the product name and the DSH abbreviation in Markdown prose', () => {
    expect(branded('DeepSeek Harness is an all-plugin harness.')).toBe('NexCoreCode Harness is an all-plugin harness.')
    expect(branded('# DSH home\n\nDSH\'s plugins, DSH-specific keys and the [DSH Desktop](guide.md) page.'))
      .toBe('# NexCoreCode home\n\nNexCoreCode\'s plugins, NexCoreCode-specific keys and the [NexCoreCode Desktop](guide.md) page.')
    expect(branded('对于 DSH 相关问题，请阅读 DeepSeek Harness 文档。')).toBe('对于 NexCoreCode 相关问题，请阅读 NexCoreCode Harness 文档。')
    expect(branded('---\ndescription: Review DeepSeek Harness plugins\n---')).toBe('---\ndescription: Review NexCoreCode Harness plugins\n---')
  })

  it('keeps code, link destinations, identifiers, the attribution and the upstream citation', () => {
    const kept = [
      'Set `DSH_HOME` or `DeepSeek Harness` in code, and read [the guide](../DSH/DeepSeek%20Harness.md).',
      'See <https://example.com/DSH> and DSH_HOME, DSHConfig, $DSH, ./DSH, a DSH-1 key and DSHs.',
      'NexCoreCode Harness is built on DeepSeek Harness. Built on DeepSeek Harness. 基于 DeepSeek Harness 构建。',
      '  title={DeepSeek Harness: Everything is a Plugin},',
      '```sh\nDSH_HOME=x dsh web # DeepSeek Harness\n```',
    ].join('\n')
    expect(renameProductName('docs/example.md', kept)).toEqual({ text: kept, replacements: 0 })
  })

  it('renames package descriptions and website strings, counts replacements and is idempotent', () => {
    const manifest = '{\n  "name": "@nexcorecode/harness-x",\n  "description": "DSH seam for the DeepSeek Harness",\n  "keywords": ["DSH"]\n}\n'
    expect(renameProductName('packages/x/y/package.json', manifest)).toEqual({
      text: manifest.replace('DSH seam for the DeepSeek Harness', 'NexCoreCode seam for the NexCoreCode Harness'),
      replacements: 2,
    })
    expect(branded("title: 'DeepSeek Harness', label: 'Uninstall DSH Desktop'", 'website/docs.ts'))
      .toBe("title: 'NexCoreCode Harness', label: 'Uninstall NexCoreCode Desktop'")
    const once = branded('DSH and DeepSeek Harness')
    expect(once).toBe('NexCoreCode and NexCoreCode Harness')
    expect(renameProductName('docs/example.md', once)).toEqual({ text: once, replacements: 0 })
  })

  it('keeps generated Markdown, whose generator owns its text', () => {
    for (const [file, header] of [
      ['docs/catalog.md', '<!-- Generated by scripts/gen-doc-graphs.ts - do not edit by hand.'],
      ['docs/catalog.md', '<!-- Generated by scripts/gen-tool-catalog.ts — do not edit by hand.'],
      ['docs/catalog.zh.md', '<!-- 英文源文件由 scripts/gen-tool-catalog.ts 生成；本中文文件是通过双语配对维护的经评审对侧。'],
    ] as const) {
      const generated = `${header} -->\n\n# DSH Base Composition\n`
      expect(renameProductName(file, generated), file).toEqual({ text: generated, replacements: 0 })
    }
    expect(branded('<!-- Not generated -->\n\n# DSH Base Composition\n')).toBe('<!-- Not generated -->\n\n# NexCoreCode Base Composition\n')
  })

  it('applies only to documentation, package manifests and website sources outside skipped paths', () => {
    for (const file of [
      'docs/user/index.md',
      'AGENTS.md',
      '.agents/skills/dsh-doc-writing/SKILL.md',
      '.agents/notes/implemented/architecture/note.md',
      'packages/core/core/README.md',
      'packages/core/core/package.json',
      'package.json',
      'website/docs.ts',
    ]) {
      expect(isProductSkippedPath(file, context), file).toBe(false)
    }
    for (const file of [
      'README.md',
      'README.zh.md',
      'BRAND_GUIDELINES.md',
      'CONTRIBUTING.zh.md',
      'THIRD_PARTY_NOTICES.md',
      'LICENSING.md',
      'plans/nexcorecode-rebrand.md',
      '.agents/notes/archived/architecture/note.md',
      'docs/upgrade-guide/v0.2.1/item/guide.md',
      'snapshots/session/x/expected.md',
      'python/README.md',
      'apps/desktop/README.md',
      'packages/client/ui-brand-official/README.md',
      'vendor/cordis/README.md',
      'apps/web/tests/expected/onboarding.expected.md',
      'packages/preset/agent-preset/skills/dsh-doc/SKILL.md',
      'packages/preset/agent-preset/skills/dsh-doc/references/packages.md',
      'packages/skill/skill-office/assets/office/SKILL.md',
      'packages/core/core/src/index.ts',
      'website/docs.spec.ts',
    ]) {
      expect(isProductSkippedPath(file, context), file).toBe(true)
    }
  })
})

describe('nexcore-rename product name in UI copy', () => {
  function copied(text: string, file = 'packages/client/ui-example/src/client/locales.ts'): string {
    return renameUiCopy(file, text).text
  }

  it('renames the product name and the DSH abbreviation inside string literals of every language', () => {
    expect(copied("export const en = { restart: 'Restart DSH to apply it.', brand: \"DeepSeek Harness\" }"))
      .toBe("export const en = { restart: 'Restart NexCoreCode to apply it.', brand: \"NexCoreCode Harness\" }")
    expect(copied("const zh = { 'a.b': '请重启 DSH 使更改生效。', c: 'DSHを再起動' }"))
      .toBe("const zh = { 'a.b': '请重启 NexCoreCode 使更改生效。', c: 'NexCoreCodeを再起動' }")
    expect(copied('const msg = `runs DSH ${version}; needs DSH ${range}`'))
      .toBe('const msg = `runs NexCoreCode ${version}; needs NexCoreCode ${range}`')
  })

  it('renames German compounds that start with DSH and keeps codes', () => {
    expect(copied("const de = { a: 'Der DSH-Prozess, die DSH-Version und ein DSH-Update', b: 'DSH-1 und DSH-API' }"))
      .toBe("const de = { a: 'Der NexCoreCode-Prozess, die NexCoreCode-Version und ein NexCoreCode-Update', b: 'DSH-1 und DSH-API' }")
  })

  it('keeps comments, identifiers, variables, prompts and the account service copy', () => {
    const kept = [
      '/** DSH dictionary for DeepSeek Harness. */',
      '// Restart DSH.',
      "const DSH_HOME = process.env.DSH_HOME ?? 'DSH_HOME'",
      "export const en = { 'createPrompt.sidebar': 'Create a DSH plugin.', 'recommend.x.prompt': 'Check DSH.' }",
      "export const zh = { settingsSignedOutTitle: '当前未登录 DeepSeek Harness 账号', settingsSignedOutDescription: 'Sign in to DeepSeek Harness' }",
      "export const ja = { onboardingCreditDescription: 'DeepSeek Harness charges credits.' }",
    ].join('\n')
    expect(renameUiCopy('packages/client/ui-example/src/client/locales.ts', kept)).toEqual({ text: kept, replacements: 0 })
  })

  it('renames JSX text, counts replacements and is idempotent', () => {
    expect(renameUiCopy('packages/x/src/client/locale.tsx', 'const a = <p>DSH and DeepSeek Harness</p>'))
      .toEqual({ text: 'const a = <p>NexCoreCode and NexCoreCode Harness</p>', replacements: 2 })
    const once = copied("const en = { a: 'DSH-Version of DSH' }")
    expect(renameUiCopy('packages/client/ui-example/src/client/locales.ts', once)).toEqual({ text: once, replacements: 0 })
  })

  it('applies only to package locale dictionaries and the listed message sources', () => {
    for (const file of [
      'packages/client/locale/src/locales/en.ts',
      'packages/client/ui-chat/src/client/locale.ts',
      'packages/client/ui-settings-account/src/client/locales/onboarding.ts',
      'packages/client/ui-schedule/src/client/recommendation-locales.ts',
      'packages/experimental/cua/src/mouse-control-locales.ts',
      'packages/connector/notion/src/locales.ts',
      'packages/sdk/client/src/client.ts',
      'apps/cli/src/plugin.ts',
    ]) {
      expect(isUiCopySkippedPath(file, context), file).toBe(false)
    }
    for (const file of [
      'apps/desktop/src/locale.ts',
      'packages/client/locale/src/client/index.ts',
      'packages/client/locale/tests/locale.client.spec.ts',
      'packages/core/system-prompt/src/index.ts',
      'packages/boot/plugin-manager/src/tools.ts',
      'packages/client/ui-chat/src/client/locale.md',
    ]) {
      expect(isUiCopySkippedPath(file, context), file).toBe(true)
    }
  })
})

describe('nexcore-rename recorded inventory allowances', () => {
  const file = 'packages/example/tests/drain.spec.ts'
  const before = [
    "const mocked = await import('@deepseek-ai/dsh-atomic-write') as unknown as { gate: () => void }",
    'const other = value as unknown as { gate: () => void }',
    '',
  ].join('\n')
  const after = renameText(file, before).text

  it('reports only the findings whose syntax tokens hold a renamed spelling', () => {
    const [renamedCast, otherCast] = findUnknownCasts(file, before)
    const moves = moveFingerprints(findUnknownCasts, file, before, after)
    expect(moves).toEqual([{ file, from: renamedCast?.fingerprint, to: findUnknownCasts(file, after)[0]?.fingerprint }])
    expect(moves[0]?.from).not.toBe(moves[0]?.to)
    expect(findUnknownCasts(file, after)[1]?.fingerprint).toBe(otherCast?.fingerprint)
  })

  it('ignores files outside the inventory gates and rejects a changed finding count', () => {
    expect(moveFingerprints(findUnknownCasts, 'vendor/cordis/src/index.ts', before, after)).toEqual([])
    expect(moveFingerprints(findUnknownCasts, 'docs/example.md', before, after)).toEqual([])
    expect(() => moveFingerprints((_file, text) => findUnknownCasts(file, text).slice(text === after ? 1 : 0), file, before, after))
      .toThrow('the rename changed the number of gate findings in packages/example/tests/drain.spec.ts')
  })

  it('moves recorded allowances and grants none to unrecorded findings', () => {
    const [a, b, c, d] = ['a'.repeat(64), 'b'.repeat(64), 'c'.repeat(64), 'd'.repeat(64)] as const
    const baseline = { [file]: { [a]: 2, [c]: 1 } }
    const moved = moveAllowances(baseline, [
      { file, from: a, to: b },
      { file, from: a, to: b },
      { file, from: d, to: c },
      { file: 'packages/example/tests/other.spec.ts', from: a, to: b },
    ])
    expect(moved).toBe(2)
    expect(baseline).toEqual({ [file]: { [b]: 2, [c]: 1 } })
  })
})
