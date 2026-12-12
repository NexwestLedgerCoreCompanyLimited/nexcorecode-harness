// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
/**
 * Rename the DeepSeek Harness npm scope to the NexCoreCode scope in tracked text files, and the
 * `dsh` command to `nexcore` where Markdown code shows it.
 *
 * `@deepseek-ai/dsh-<name>` becomes `@nexcorecode/harness-<name>`, `@deepseek-ai/dsh` becomes
 * `@nexcorecode/harness`, and every other `@deepseek-ai/<name>` becomes `@nexcorecode/<name>`.
 * The rules cover the plain spelling, the spellings inside regular expressions, Windows paths and
 * split path segments, and the dashed and joined spellings that heading slugs and npm tarball
 * names use. The external `@deepseek-ai/libreoffice-kit*` packages, frozen Session generations,
 * frozen documents including the upgrade guides of released versions, the recorded npm
 * resolution of the published `@deepseek-ai/dsh` package, and the plugin names that released
 * sessions recorded keep their spelling. plans/nexcorecode-rebrand.md explains each rule.
 *
 * A recorded inventory of a source-form gate keys each allowance by a fingerprint of the finding's
 * syntax tokens, and a renamed string literal inside a finding changes that fingerprint. The rename
 * moves each such allowance to the renamed fingerprint, so the recorded counts stay the same.
 *
 * In Markdown, `dsh` becomes `nexcore` where a code span or fenced code block invokes it with a
 * launcher argument, such as `dsh web` or `pnpm dsh --profile headless`, and where a code span that
 * holds only `dsh` names the command, as in "the `dsh` CLI". Prose, manifest keys such as
 * `engines.dsh`, test inputs and expected outputs, snapshot text, and the Python and Desktop
 * documents, whose `dsh` commands later milestones rename, keep `dsh` there.
 *
 * In every text file, the launcher's output prefixes `dsh:`, `dsh web:` and `dsh <word>:` become
 * `nexcore:`, `nexcore web:` and `nexcore <word>:` where a string, regular expression, code span or
 * expected-output line opens them. Startup labels such as `'dsh web'`, the runtime messages that
 * name `dsh web`, and the `'dsh'` diagnostic prefix that callers pass to app-boot follow them.
 * Vendored files and the Python and Desktop sources keep their prefixes for later milestones.
 *
 * The product name "DeepSeek Harness" becomes "NexCoreCode Harness", and the `DSH` abbreviation
 * "NexCoreCode", in documentation prose outside code, in `package.json` descriptions and in website
 * sources. "Built on DeepSeek Harness", the upstream citation title, DeepSeek's brand guidelines and
 * contribution policy, the hand-edited root READMEs, generated documents, and the snapshot, Python,
 * Desktop, brand artwork, vendored, test and model-context files keep the old name.
 *
 * The same names become the new ones inside the string literals of the packages' locale dictionaries
 * and of the listed sources of user-visible messages. Comments, prompts that a model receives and
 * the copy that names DeepSeek's account service keep the old name.
 *
 * Usage: `node --experimental-strip-types scripts/nexcore-rename.ts [--check] [path-prefix ...]`.
 * With `--check` it writes nothing and exits 1 while a tracked file still needs the rename. It needs
 * installed dependencies, because the inventory gates parse source with TypeScript.
 */
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'
import { countInventory, isInventorySource, type InventoryBaseline, type InventoryFinding } from './baseline-inventory.ts'
import { findEmptyCatches } from './verify-empty-catch.ts'
import { findUnknownCasts } from './verify-no-unknown-casts.ts'

const root = resolve(import.meta.dirname, '..')

const NEW_SCOPE = '@nexcorecode'
const OLD_NAME_PREFIX = 'dsh'
const NEW_NAME_PREFIX = 'harness'
const KEPT_EXTERNAL_NAME = 'libreoffice-kit'
const OLD_COMMAND = 'dsh'
const NEW_COMMAND = 'nexcore'

/**
 * The scope, an optional separator and an optional package name that decides the rename. The
 * separators are `/`, a regular-expression `\/` or escaped `\\/`, a URL-encoded `%2f` or `%2F`, a
 * Windows `\` or escaped `\\`, and a quoted argument list such as `'@deepseek-ai', 'dsh-core'`.
 */
const SCOPED_NAME = /@deepseek-ai(\/|\\\/|\\\\\/|%2[fF]|\\\\|\\|['"`]\s*,\s*['"`])?(libreoffice-kit|dsh(?!\w))?/gu

/**
 * A quoted scope that a Python path joins to an external `libreoffice-kit` package, such as
 * `"@deepseek-ai" / "libreoffice-kit-wasm"` or `"@deepseek-ai").glob("libreoffice-kit-*")`.
 */
const KEPT_EXTERNAL_PATH_TAIL = /^["'`]\s*(?:\)\.glob\(|\/)\s*\(?["'`]libreoffice-kit/u

/** The dashed spelling: a heading slug or npm tarball name such as `deepseek-ai-dsh-core`. */
const DASHED_NAME = /deepseek-ai-(dsh(?!\w))?/gu

/** The slug spelling without the slash, such as `deepseek-aidsh-tool-bash` for `@deepseek-ai/dsh-tool-bash`. */
const JOINED_NAME = /deepseek-ai(?:(dsh)(?![a-z0-9_])|(?=[a-z]))/gu

/** A file in the upgrade guides of one release, `docs/upgrade-guide/v<version>/`. */
const UPGRADE_GUIDE = /^docs\/upgrade-guide\/v([^/]+)\//u

/** A Session JSONL path with a `.v<N>` generation suffix, or a `session[.<n>].jsonl` v0 file. */
const SESSION_FIXTURE = /^(?:(.+)\/)?(?:[^/]+\.v(\d+)|session(?:\.\d+)?)\.jsonl$/u

/**
 * A plugin message source as released sessions recorded it, in TypeScript, JSON or escaped JSON,
 * for example `kind: 'plugin', plugin: '@deepseek-ai/dsh-system-prompt'`.
 */
const RECORDED_PLUGIN_SOURCE = /kind\\?["']?\s*:\s*\\?["']plugin\\?["']\s*,\s*\\?["']?plugin\\?["']?\s*:\s*\\?["']@deepseek-ai\/[\w-]+/gu

/** Paths whose text is frozen, generated from other files, or describes this rename. */
const SKIPPED_PATHS: readonly RegExp[] = [
  /^LICENSE$/u,
  /^LICENSING\.md$/u,
  /^licenses\//u,
  /^TRADEMARKS\.md$/u,
  /^plans\//u,
  /^\.agents\/notes\/archived\//u,
  /^docs\/persistence-changes\//u,
  /^scripts\/nexcore-rename(?:\.spec)?\.ts$/u,
  /^docs\/upgrade-guide\/v[^/]+\/package-scope-nexcorecode\//u,
  /^docs\/upgrade-guide\/v[^/]+\/nexcore-command\//u,
  /^docs\/upgrade-guide\/v[^/]+\/nexcore-home\//u,
  // The recorded public npm resolution of the published @deepseek-ai/dsh package and its catalog.
  /^scripts\/dependency-catalog\//u,
  /^scripts\/gen-dependency-catalog(?:\.spec)?\.ts$/u,
  /^docs\/dependency-catalog\.json$/u,
]

/**
 * Markdown paths that keep the `dsh` command in addition to {@link SKIPPED_PATHS}: test inputs and
 * expected outputs, snapshot text that models see, vendored copies, and the Python and Desktop
 * documents, whose wheel and application still install a command named `dsh`.
 */
const COMMAND_SKIPPED_PATHS: readonly RegExp[] = [
  /^snapshots\//u,
  /(?:^|\/)(?:expected|fixtures)\//u,
  /^vendor\//u,
  /^python\//u,
  /^apps\/desktop\//u,
]

/**
 * Launcher arguments that follow the command name in an invocation: launcher flags, help
 * placeholders, the shipped profile names and the `plugin` forwarder.
 */
const COMMAND_ARGUMENT = String.raw`(?:--profile|--patch|--help|--version|--dump-config-schema|--dump-default-config|--dump-config`
  + String.raw`|--from-default-profile|-h|-V|\[--profile\]|<[a-z.-]+>|\.\.\.|…|web|tui|headless|acp|sdk-minimal|sdk|rescue|plugin|cua-mcp)`

/**
 * `dsh` as a command word followed by a launcher argument. An argument followed by `:`, `-` or a
 * word character is part of an output prefix such as `dsh web:` or `dsh plugin-manager:`, and a
 * preceding `:` belongs to a script name such as `release:dsh`.
 */
const COMMAND_INVOCATION = new RegExp(String.raw`(?<![\w@/.$:-])${OLD_COMMAND}(?= ${COMMAND_ARGUMENT}(?![\w:-]))`, 'gu')

/** A code span that holds only the command name, followed by a word that names it as the command. */
const COMMAND_NAME = new RegExp(`\`${OLD_COMMAND}\`(?= (?:CLI|launcher|commands|command|bin|executable|命令|启动器|可执行程序)(?![A-Za-z]))`, 'gu')

/** A code span delimited by one run of backticks. */
const CODE_SPAN = /(`+)(?!`)(.+?)(?<!`)\1(?!`)/gu

/** An opening or closing code fence. */
const FENCE = /^ {0,3}(`{3,}|~{3,})/u

/** Where a Markdown line sits relative to fenced code blocks. */
type FencePosition = 'fence' | 'inside' | 'outside'

/**
 * Track fenced code blocks across the lines of one Markdown text.
 * @returns A function that classifies each next line: `fence` for an opening or closing marker line,
 * `inside` for a line within a block, and `outside` for prose.
 */
function trackFences(): (line: string) => FencePosition {
  let fence: string | undefined
  return (line) => {
    const marker = FENCE.exec(line)?.[1]
    if (fence === undefined) {
      if (marker === undefined) return 'outside'
      fence = marker
      return 'fence'
    }
    if (marker !== undefined && marker[0] === fence[0] && marker.length >= fence.length && line.trim() === marker) {
      fence = undefined
      return 'fence'
    }
    return 'inside'
  }
}

/**
 * Paths that keep the output prefixes in addition to {@link SKIPPED_PATHS}: vendored copies, and the
 * Python and Desktop sources and documents, whose `dsh` commands and `dsh desktop:` prefixes later
 * milestones rename.
 */
const OUTPUT_SKIPPED_PATHS: readonly RegExp[] = [
  /^vendor\//u,
  /^python\//u,
  /^apps\/desktop\//u,
]

/** A JavaScript or TypeScript source file. */
const CODE_FILE = /\.[cm]?[jt]sx?$/u

/**
 * The rest of an output prefix after `dsh`: an optional word such as ` web` or ` plugin-manager`,
 * then a colon followed by the message's space or by the backtick that closes a code span.
 */
const PREFIX_TAIL = String.raw`(?: [a-z][a-z-]*)?:(?=[ \x60])`

/**
 * `dsh` that opens an output prefix inside a string, template, regular expression or code span: right
 * after a quote or backtick, a `/`, `^` or `|` of a regular expression, a `(?:` group, an escaped
 * newline, a template expression's `}`, or another prefix such as `Error: `. Manifest keys such as
 * `dsh: { bundle }` and `engines: { dsh: range }` follow `{`, `,` or indentation, and prose follows a
 * space, so they keep `dsh`.
 */
const OUTPUT_PREFIX = new RegExp(String.raw`(?<=['"\x60/^|}]|\\n|\(\?:|: )${OLD_COMMAND}(?=${PREFIX_TAIL})`, 'gu')

/** `dsh` that opens an output prefix at the start of a line of an expected-output text file. */
const OUTPUT_PREFIX_LINE = new RegExp(String.raw`^${OLD_COMMAND}(?=${PREFIX_TAIL})`, 'gmu')

/**
 * A quoted string that holds only a prefix label such as `dsh web`, which the Web runtime prints
 * before a startup URL. The first group holds the quote and the second the rest of the label.
 */
const OUTPUT_LABEL = new RegExp(String.raw`(['"])${OLD_COMMAND}( [a-z][a-z-]*\1)`, 'gu')

/** Runtime messages that name the `dsh web` command, with their renamed text. */
const OUTPUT_MESSAGES: readonly (readonly [string, string])[] = [
  [
    'dsh web authentication required; reopen the URL printed by dsh web.',
    'nexcore web authentication required; reopen the URL printed by nexcore web.',
  ],
  ['use the dsh web URL printed at startup', 'use the nexcore web URL printed at startup'],
]

/**
 * app-boot functions that take the launcher's diagnostic prefix as an argument. Callers pass the
 * command name, and app-boot opens each diagnostic with it.
 */
const PREFIX_PARAMETER_FUNCTIONS = [
  'loadLayeredEnv',
  'loadOptionalPatches',
  'loadOverlayPatches',
  'loadProfile',
  'loadProfileDirectory',
  'readBundlePatches',
  'readProfileManifest',
  'readProfilePatches',
  'recomposeProfile',
  'reconcileProfilePatches',
  'reportSkippedBundles',
  'resolveBundleDir',
  'sanitizeProfile',
]

/**
 * `'dsh'` passed as a whole argument to one of {@link PREFIX_PARAMETER_FUNCTIONS}, with no call or
 * parenthesis between the function name and the argument. The first group holds the text before it.
 */
const PREFIX_ARGUMENT = new RegExp(
  String.raw`(\b(?:${PREFIX_PARAMETER_FUNCTIONS.join('|')})\([^()]*?(?<=[(,]\s*))'${OLD_COMMAND}'(?=\s*[,)])`,
  'gu',
)

/** The diagnostic prefix held in a launcher constant or a parameter default. */
const PREFIX_VALUE = new RegExp(String.raw`(?<=\bconst (?:NAME|BIN_NAME) = |\bbinName = )'${OLD_COMMAND}'`, 'gu')

/** The documented default of a diagnostic-prefix parameter. */
const PREFIX_DEFAULT_DOC = new RegExp(String.raw`(?<=@param binName\b[^\n]*defaults to )\x60${OLD_COMMAND}\x60`, 'gu')

const NEW_PRODUCT = 'NexCoreCode Harness'
const NEW_SHORT_PRODUCT = 'NexCoreCode'

/**
 * Paths whose product name stays in addition to {@link SKIPPED_PATHS}: DeepSeek's brand guidelines
 * and contribution policy, the generated third-party notices, the root READMEs, which are edited by
 * hand, the snapshot, Python and Desktop files and the official brand artwork of later milestones,
 * vendored copies, test inputs and expected outputs, and the skills, references and assets that
 * packages load into model context.
 */
const PRODUCT_SKIPPED_PATHS: readonly RegExp[] = [
  /^(?:BRAND_GUIDELINES|CONTRIBUTING|README|THIRD_PARTY_NOTICES)(?:\.zh)?\.md$/u,
  /^snapshots\//u,
  /^python\//u,
  /^apps\/desktop\//u,
  /^packages\/client\/ui-brand-official\//u,
  /^vendor\/[^/]+\//u,
  /(?:^|\/)(?:expected|fixtures|tests?)\//u,
  /^packages\/(?:[^/]+\/)+(?:skills|references|assets)\//u,
]

/** Website sources outside its tests, whose strings are site text. */
const WEBSITE_SOURCE = /^website\/(?!.*\.spec\.)[^]*\.[cm]?ts$/u

/** The full product name, except in "built on DeepSeek Harness" and the upstream citation title. */
const PRODUCT_NAME = /(?<![Bb]uilt on |基于 )DeepSeek Harness(?!: Everything is a Plugin)/gu

/**
 * The `DSH` abbreviation as a word, also before a hyphen and a lowercase word as in `DSH-specific`.
 * `DSH_` variables, identifiers and paths keep their spelling.
 */
const SHORT_PRODUCT_NAME = /(?<![A-Za-z0-9_$`/.-])DSH(?![A-Za-z0-9_]|-[^a-z])/gu

/** Markdown that prose renames skip: code spans, link destinations and autolinks. */
const MARKDOWN_LITERAL = /(`+)(?!`).+?(?<!`)\1(?!`)|\]\([^)]*\)|<https?:[^>]*>/gu

/** The top-level `description` value of a `package.json`. */
const PACKAGE_DESCRIPTION = /^( {2}"description": ")((?:[^"\\]|\\.)*)(")/mu

/**
 * The first line of a Markdown file that a repository generator writes, or of the reviewed Chinese
 * counterpart that mirrors a generated English file.
 */
const GENERATED_MARKDOWN = /^<!-- (?:Generated by scripts\/[\w./-]+ (?:-|—) do not edit by hand\.|英文源文件由 scripts\/[\w./-]+ 生成)/u

/**
 * Locale dictionaries of packages, whose string values are UI copy: the client locale package, the
 * client and connector dictionaries, and the `*-locales.ts` modules. The Desktop app's dictionary
 * belongs to M2d.
 */
const UI_COPY_DICTIONARY = /^packages\/(?:[^/]+\/)+src\/(?:[^/]+\/)*(?:locales?|[\w-]+-locales)(?:\/[\w-]+)?\.tsx?$/u

/**
 * Sources outside the locale dictionaries whose string literals are user-visible messages: CLI
 * errors, the turn-failure row, the Web title, app-boot and plugin-install errors, the OAuth result
 * page and client name, the inspector target title, and the TypeScript SDK's errors.
 */
const UI_COPY_FILES: ReadonlySet<string> = new Set([
  'apps/cli/src/plugin.ts',
  'apps/web/vite.config.ts',
  'packages/boot/app-boot/src/bundle-platform.ts',
  'packages/boot/app-boot/src/profile-compatibility.ts',
  'packages/boot/plugin-manager/src/official-install-target.ts',
  'packages/client/ui-chat/src/client/conversation-nodes/turn-error.ts',
  'packages/experimental/inspector/src/worker/bridge/endpoint.ts',
  'packages/mcp/mcp-client/src/oauth.ts',
  'packages/sdk/client/src/api.ts',
  'packages/sdk/client/src/client.ts',
  'packages/sdk/server/src/server.ts',
])

/**
 * The `DSH` abbreviation as the first part of a hyphenated compound noun in UI copy, such as the
 * German `DSH-Version`, which {@link SHORT_PRODUCT_NAME} keeps because documentation uses the same
 * form for codes such as `DSH-1`.
 */
const SHORT_PRODUCT_COMPOUND = /(?<![A-Za-z0-9_$`/.-])DSH(?=-\p{Lu}\p{Ll})/gu

/** Dictionary keys whose values a model receives as a prompt; M2e owns their wording. */
const MODEL_VISIBLE_KEY = /prompt/iu

/**
 * Dictionary keys that name DeepSeek's account service, which signs users in and charges the credits
 * that tasks spend, rather than the harness.
 */
const ACCOUNT_SERVICE_KEYS: ReadonlySet<string> = new Set([
  'onboardingCreditDescription',
  'settingsSignedOutDescription',
  'settingsSignedOutTitle',
])

/** One spelling that released Session generations recorded and that the files under `path` must keep. */
export interface KeptLiteral {
  /** Repository-relative paths that keep the spelling. */
  readonly path: RegExp
  /** The exact recorded spelling. */
  readonly literal: string
}

/** Legacy plugin names that the Session format migrations match in released sessions. */
export const KEPT_LITERALS: readonly KeptLiteral[] = [
  { path: /^packages\/session\/session-format-v\d+-to-v\d+\//u, literal: '@deepseek-ai/dsh-system-prompt' },
]

/** Facts about the repository that decide which Session fixtures and upgrade guides are frozen. */
export interface RenameContext {
  /** The current `SESSION_FORMAT_VERSION`; fixtures of an earlier generation are frozen. */
  readonly sessionFormatVersion: number
  /** Scenario directories whose `snapshot.yml` pins a `sessionFormat`; their fixtures are frozen. */
  readonly pinnedScenarios: ReadonlySet<string>
  /** The root `package.json` version; upgrade guides of every other, released version are frozen. */
  readonly version: string
}

/** Result of renaming one file's text. */
export interface RenameResult {
  /** The renamed text; equal to the input when nothing changed. */
  readonly text: string
  /** Number of replaced spellings. */
  readonly replacements: number
}

/**
 * Decide whether a tracked path keeps its text unchanged.
 * @param file - Repository-relative path with `/` separators.
 * @param context - Session format version, pinned scenarios and root version.
 * @returns true for frozen, generated-elsewhere and self-describing paths.
 */
export function isSkippedPath(file: string, context: RenameContext): boolean {
  if (SKIPPED_PATHS.some(pattern => pattern.test(file))) return true
  const guide = UPGRADE_GUIDE.exec(file)
  if (guide !== null) return guide[1] !== context.version
  const fixture = SESSION_FIXTURE.exec(file)
  if (fixture === null) return false
  const directory = fixture[1] ?? ''
  const generation = fixture[2] === undefined ? 0 : Number(fixture[2])
  return generation < context.sessionFormatVersion || context.pinnedScenarios.has(directory)
}

/**
 * Decide whether a tracked path keeps the `dsh` command unchanged.
 * @param file - Repository-relative path with `/` separators.
 * @param context - Session format version, pinned scenarios and root version.
 * @returns true for every path that is not Markdown, and for frozen, test, snapshot, vendored, Python and Desktop Markdown.
 */
export function isCommandSkippedPath(file: string, context: RenameContext): boolean {
  return !file.endsWith('.md') || isSkippedPath(file, context) || COMMAND_SKIPPED_PATHS.some(pattern => pattern.test(file))
}

function renameInvocations(text: string): RenameResult {
  let replacements = 0
  const renamed = text.replace(COMMAND_INVOCATION, () => {
    replacements += 1
    return NEW_COMMAND
  })
  return { text: renamed, replacements }
}

/**
 * Take the width that the longer command name added out of the padding before a trailing `#`
 * comment, so that comments aligned in one code block stay aligned.
 */
function keepCommentColumn(line: string, replacements: number): string {
  const added = replacements * (NEW_COMMAND.length - OLD_COMMAND.length)
  const padding = new RegExp(String.raw`(\S)( {${String(added + 1)},})#`, 'u')
  return line.replace(padding, (_match: string, before: string, spaces: string) => `${before}${spaces.slice(added)}#`)
}

/**
 * Rename the `dsh` command to `nexcore` where Markdown code shows it: invocations inside code spans
 * and fenced code blocks, and code spans that name the command.
 * @param text - The Markdown text.
 * @returns The renamed text and the number of replaced command names.
 */
export function renameCommandInMarkdown(text: string): RenameResult {
  let replacements = 0
  const position = trackFences()
  const lines = text.split('\n').map((line) => {
    const where = position(line)
    if (where === 'fence') return line
    if (where === 'inside') {
      const renamed = renameInvocations(line)
      replacements += renamed.replacements
      return renamed.replacements === 0 ? line : keepCommentColumn(renamed.text, renamed.replacements)
    }
    return line
      .replace(CODE_SPAN, (span: string) => {
        const renamed = renameInvocations(span)
        replacements += renamed.replacements
        return renamed.text
      })
      .replace(COMMAND_NAME, () => {
        replacements += 1
        return `\`${NEW_COMMAND}\``
      })
  })
  return { text: lines.join('\n'), replacements }
}

/**
 * Decide whether a tracked path keeps the `dsh` output prefixes unchanged.
 * @param file - Repository-relative path with `/` separators.
 * @param context - Session format version, pinned scenarios and root version.
 * @returns true for frozen, vendored, Python and Desktop paths.
 */
export function isOutputSkippedPath(file: string, context: RenameContext): boolean {
  return isSkippedPath(file, context) || OUTPUT_SKIPPED_PATHS.some(pattern => pattern.test(file))
}

/**
 * Rename the launcher's output prefixes to `nexcore` in one file's text: prefixes that a string,
 * regular expression, code span or expected-output line opens, startup labels and the runtime
 * messages that name `dsh web`, and in source files the diagnostic prefix that callers pass to app-boot.
 * @param file - Repository-relative path, whose extension selects the line and source rules.
 * @param text - The file's text.
 * @returns The renamed text and the number of replaced prefixes.
 */
export function renameOutputPrefixes(file: string, text: string): RenameResult {
  let replacements = 0
  const replaceWith = (replacement: string) => (): string => {
    replacements += 1
    return replacement
  }
  let working = text.replace(OUTPUT_PREFIX, replaceWith(NEW_COMMAND))
  if (file.endsWith('.txt')) working = working.replace(OUTPUT_PREFIX_LINE, replaceWith(NEW_COMMAND))
  working = working.replace(OUTPUT_LABEL, (_match: string, quote: string, rest: string) => {
    replacements += 1
    return quote + NEW_COMMAND + rest
  })
  for (const [message, renamed] of OUTPUT_MESSAGES) {
    const parts = working.split(message)
    replacements += parts.length - 1
    working = parts.join(renamed)
  }
  if (!CODE_FILE.test(file)) return { text: working, replacements }
  working = working.replace(PREFIX_ARGUMENT, (_match: string, call: string) => {
    replacements += 1
    return `${call}'${NEW_COMMAND}'`
  })
  working = working.replace(PREFIX_VALUE, replaceWith(`'${NEW_COMMAND}'`))
  working = working.replace(PREFIX_DEFAULT_DOC, replaceWith(`\`${NEW_COMMAND}\``))
  return { text: working, replacements }
}

/**
 * Decide whether a tracked path keeps the product name unchanged.
 * @param file - Repository-relative path with `/` separators.
 * @param context - Session format version, pinned scenarios and root version.
 * @returns true for every path other than Markdown, `package.json` and website sources, and for the
 * frozen, hand-edited, later-milestone, vendored, test and model-context paths among them.
 */
export function isProductSkippedPath(file: string, context: RenameContext): boolean {
  const named = file.endsWith('.md') || file === 'package.json' || file.endsWith('/package.json') || WEBSITE_SOURCE.test(file)
  return !named || isSkippedPath(file, context) || PRODUCT_SKIPPED_PATHS.some(pattern => pattern.test(file))
}

function renameProductInProse(prose: string): RenameResult {
  let replacements = 0
  const text = prose
    .replace(PRODUCT_NAME, () => {
      replacements += 1
      return NEW_PRODUCT
    })
    .replace(SHORT_PRODUCT_NAME, () => {
      replacements += 1
      return NEW_SHORT_PRODUCT
    })
  return { text, replacements }
}

function renameProductInMarkdown(text: string): RenameResult {
  let replacements = 0
  const rename = (prose: string): string => {
    const renamed = renameProductInProse(prose)
    replacements += renamed.replacements
    return renamed.text
  }
  const position = trackFences()
  const lines = text.split('\n').map((line) => {
    if (position(line) !== 'outside') return line
    let renamed = ''
    let start = 0
    for (const literal of line.matchAll(MARKDOWN_LITERAL)) {
      renamed += rename(line.slice(start, literal.index)) + literal[0]
      start = literal.index + literal[0].length
    }
    return renamed + rename(line.slice(start))
  })
  return { text: lines.join('\n'), replacements }
}

/**
 * Rename the product name "DeepSeek Harness" to "NexCoreCode Harness" and the `DSH` abbreviation to
 * "NexCoreCode": in Markdown prose outside fenced code blocks, code spans and link destinations, in
 * the top-level `description` of a `package.json`, and in website sources. Generated Markdown and
 * the Chinese counterparts of generated English files keep the text that the generator owns.
 * @param file - Repository-relative path, whose name selects the rule.
 * @param text - The file's text.
 * @returns The renamed text and the number of replaced names.
 */
export function renameProductName(file: string, text: string): RenameResult {
  if (file.endsWith('.md')) return GENERATED_MARKDOWN.test(text) ? { text, replacements: 0 } : renameProductInMarkdown(text)
  if (WEBSITE_SOURCE.test(file)) return renameProductInProse(text)
  let replacements = 0
  const renamed = text.replace(PACKAGE_DESCRIPTION, (_match: string, open: string, value: string, close: string) => {
    const description = renameProductInProse(value)
    replacements = description.replacements
    return open + description.text + close
  })
  return { text: renamed, replacements }
}

/**
 * Decide whether a tracked path keeps the product name in its string literals.
 * @param file - Repository-relative path with `/` separators.
 * @param context - Session format version, pinned scenarios and root version.
 * @returns false only for the locale dictionaries and the listed user-visible message sources.
 */
export function isUiCopySkippedPath(file: string, context: RenameContext): boolean {
  return !(UI_COPY_DICTIONARY.test(file) || UI_COPY_FILES.has(file)) || isSkippedPath(file, context)
}

/** The property name of an object literal entry, when it is written as an identifier, string or number. */
function propertyName(node: ts.PropertyAssignment): string | undefined {
  const { name } = node
  return ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) ? name.text : undefined
}

function isCopyLiteral(node: ts.Node): boolean {
  return ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)
    || ts.isJsxText(node)
}

/**
 * Rename the product name "DeepSeek Harness" to "NexCoreCode Harness" and the `DSH` abbreviation to
 * "NexCoreCode" inside the string literals and template text of a UI copy source. Comments and
 * identifiers keep their text, and so do the values of keys that a model receives as a prompt and of
 * keys that name DeepSeek's account service.
 * @param file - Repository-relative path, whose extension selects TSX parsing.
 * @param text - The file's text.
 * @returns The renamed text and the number of replaced names.
 */
export function renameUiCopy(file: string, text: string): RenameResult {
  const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
  const edits: { readonly start: number; readonly end: number; readonly text: string }[] = []
  let replacements = 0
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAssignment(node)) {
      const name = propertyName(node)
      if (name === undefined || (!MODEL_VISIBLE_KEY.test(name) && !ACCOUNT_SERVICE_KEYS.has(name))) visit(node.initializer)
      return
    }
    if (isCopyLiteral(node)) {
      const start = node.getStart(source)
      const prose = renameProductInProse(text.slice(start, node.end))
      let compounds = 0
      const renamed = prose.text.replace(SHORT_PRODUCT_COMPOUND, () => {
        compounds += 1
        return NEW_SHORT_PRODUCT
      })
      if (prose.replacements + compounds > 0) {
        edits.push({ start, end: node.end, text: renamed })
        replacements += prose.replacements + compounds
      }
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  let renamed = text
  for (const edit of edits.toReversed()) renamed = renamed.slice(0, edit.start) + edit.text + renamed.slice(edit.end)
  return { text: renamed, replacements }
}

/**
 * Rename the scope spellings in one file's text, keeping the legacy literals that apply to it.
 * @param file - Repository-relative path, which selects the kept literals.
 * @param text - The file's text.
 * @returns The renamed text and the number of replaced spellings.
 */
export function renameText(file: string, text: string): RenameResult {
  const placeholders: string[] = []
  let working = text.replace(RECORDED_PLUGIN_SOURCE, (match: string) => {
    placeholders.push(match)
    return placeholder(placeholders.length - 1)
  })
  for (const literal of KEPT_LITERALS.filter(entry => entry.path.test(file)).map(entry => entry.literal)) {
    working = working.split(literal).join(placeholder(placeholders.length))
    placeholders.push(literal)
  }
  let replacements = 0
  working = working.replace(SCOPED_NAME, (
    match: string, separator: string | undefined, name: string | undefined, offset: number, whole: string,
  ) => {
    if (name === KEPT_EXTERNAL_NAME) return match
    if (name === undefined && KEPT_EXTERNAL_PATH_TAIL.test(whole.slice(offset + match.length))) return match
    replacements += 1
    const scope = NEW_SCOPE + (separator ?? '')
    return name === OLD_NAME_PREFIX ? scope + NEW_NAME_PREFIX : scope
  })
  working = working.replace(DASHED_NAME, (_match: string, name: string | undefined) => {
    replacements += 1
    return name === OLD_NAME_PREFIX ? `${NEW_SCOPE.slice(1)}-${NEW_NAME_PREFIX}` : `${NEW_SCOPE.slice(1)}-`
  })
  working = working.replace(JOINED_NAME, (_match: string, name: string | undefined) => {
    replacements += 1
    return name === OLD_NAME_PREFIX ? NEW_SCOPE.slice(1) + NEW_NAME_PREFIX : NEW_SCOPE.slice(1)
  })
  placeholders.forEach((literal, index) => {
    working = working.split(placeholder(index)).join(literal)
  })
  return { text: working, replacements }
}

/** A marker that cannot occur in a text file, because text files hold no NUL characters. */
function placeholder(index: number): string {
  return `\u0000nexcore-rename-kept-${String(index)}\u0000`
}

/**
 * Read the current Session format version from the core session package.
 * @param repoRoot - Repository root.
 * @returns The value of `SESSION_FORMAT_VERSION`.
 */
export function readSessionFormatVersion(repoRoot: string): number {
  const source = readFileSync(resolve(repoRoot, 'packages/core/session/src/types.ts'), 'utf8')
  const match = /export const SESSION_FORMAT_VERSION = (\d+)/u.exec(source)
  if (match?.[1] === undefined) throw new Error('nexcore-rename: SESSION_FORMAT_VERSION not found in packages/core/session/src/types.ts')
  return Number(match[1])
}

/**
 * Read the root package version, whose upgrade-guide directory is the only one that still changes.
 * @param repoRoot - Repository root.
 * @returns The `version` field of the root `package.json`.
 */
export function readRootVersion(repoRoot: string): string {
  const manifest: unknown = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8'))
  const version = isRecord(manifest) ? manifest.version : undefined
  if (typeof version !== 'string') throw new Error('nexcore-rename: the root package.json has no version')
  return version
}

function gitLines(repoRoot: string, args: readonly string[]): string[] {
  try {
    return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
      .split('\0')
      .filter(line => line !== '')
  } catch (error) {
    // git grep exits 1 when no tracked file matches.
    if (error instanceof Error && 'status' in error && error.status === 1) return []
    throw error
  }
}

function readPinnedScenarios(repoRoot: string): Set<string> {
  const pinned = new Set<string>()
  for (const file of gitLines(repoRoot, ['ls-files', '-z', '--', 'snapshots/**/snapshot.yml'])) {
    if (/^sessionFormat:/mu.test(readFileSync(resolve(repoRoot, file), 'utf8'))) pinned.add(dirname(file))
  }
  return pinned
}

/** Source extensions whose files stay text even when a string literal holds a NUL character. */
const TEXT_EXTENSIONS = /\.(?:[cm]?[jt]sx?|json|jsonl|md|ya?ml|txt)$/u

function readTextFile(path: string): string | undefined {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (stat === undefined || !stat.isFile()) return undefined
  const bytes = readFileSync(path)
  if (bytes.includes(0) && !TEXT_EXTENSIONS.test(path)) return undefined
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch (error) {
    // A file that is not valid UTF-8 is reported as unchanged rather than rewritten with replacement characters.
    if (error instanceof TypeError) return undefined
    throw error
  }
}

/** One gate's recorded inventory, whose fingerprints can include a renamed string literal. */
interface Inventory {
  /** Repository-relative path of the recorded inventory, as the gate declares it. */
  readonly baselinePath: string
  /** The gate's finder for one file, which returns findings in AST traversal order. */
  readonly find: (file: string, text: string) => readonly InventoryFinding[]
}

/**
 * The inventories whose finders ignore package names. The Cordis root gate is absent: its finder
 * matches imports by the renamed Cordis package name, and its fingerprints cover member accesses
 * that hold no package name, so its inventory stays valid without moves.
 */
const INVENTORIES: readonly Inventory[] = [
  { baselinePath: 'scripts/empty-catch.baseline.json', find: findEmptyCatches },
  { baselinePath: 'scripts/no-unknown-casts.baseline.json', find: findUnknownCasts },
]

/** One finding whose fingerprint the rename changes. */
export interface FingerprintMove {
  /** Repository-relative path of the renamed file. */
  readonly file: string
  /** Fingerprint before the rename. */
  readonly from: string
  /** Fingerprint after the rename. */
  readonly to: string
}

/**
 * Pair one file's findings before and after the rename. The rename rewrites only the text of
 * string, template, regular-expression and comment tokens, so both scans list the same findings in
 * the same order.
 * @param find - The gate's finder for one file.
 * @param file - Repository-relative path with `/` separators.
 * @param before - The file's text before the rename.
 * @param after - The file's text after the rename.
 * @returns The findings whose fingerprint changed, in traversal order.
 * @throws When the rename changes the number of findings in the file.
 */
export function moveFingerprints(find: Inventory['find'], file: string, before: string, after: string): FingerprintMove[] {
  if (!isInventorySource(file)) return []
  const original = find(file, before)
  const renamed = find(file, after)
  if (original.length !== renamed.length) {
    throw new Error(`nexcore-rename: the rename changed the number of gate findings in ${file}`)
  }
  return original.flatMap((finding, index) => {
    const to = renamed[index]?.fingerprint
    return to === undefined || to === finding.fingerprint ? [] : [{ file, from: finding.fingerprint, to }]
  })
}

/**
 * Move recorded allowances to the renamed fingerprints. A finding that the inventory does not allow
 * gets no allowance, so its gate still rejects it.
 * @param baseline - Recorded counts keyed by repository path and fingerprint; updated in place.
 * @param moves - Fingerprint changes from {@link moveFingerprints}.
 * @returns The number of moved allowances.
 */
export function moveAllowances(baseline: InventoryBaseline, moves: readonly FingerprintMove[]): number {
  let moved = 0
  for (const { file, from, to } of moves) {
    const counts = baseline[file]
    const allowance = counts?.[from] ?? 0
    if (counts === undefined || allowance === 0) continue
    const next = new Map(Object.entries(counts))
    next.set(from, allowance - 1)
    next.set(to, (next.get(to) ?? 0) + 1)
    baseline[file] = Object.fromEntries([...next].filter(([, count]) => count > 0))
    moved += 1
  }
  return moved
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isInventoryBaseline(value: unknown): value is InventoryBaseline {
  return isRecord(value) && Object.values(value).every(counts => isRecord(counts)
    && Object.values(counts).every(count => typeof count === 'number' && Number.isSafeInteger(count) && count > 0))
}

/** A file's renamed text, held until every check has passed. */
interface PendingWrite {
  /** Absolute path of the file. */
  readonly path: string
  /** The file's new text. */
  readonly text: string
}

function moveInventoryAllowances(
  repoRoot: string,
  inventory: Inventory,
  moves: readonly FingerprintMove[],
  check: boolean,
): PendingWrite | undefined {
  const path = resolve(repoRoot, inventory.baselinePath)
  const baseline: unknown = JSON.parse(readFileSync(path, 'utf8'))
  if (!isInventoryBaseline(baseline)) throw new Error(`nexcore-rename: ${inventory.baselinePath} is not a recorded inventory`)
  const moved = moveAllowances(baseline, moves)
  const verb = check ? 'need' : 'got'
  console.log(`nexcore-rename: ${inventory.baselinePath}: ${String(moved)} allowances ${verb} renamed fingerprints.`)
  if (moved === 0) return undefined
  // Rebuilding the counts through countInventory keeps the gate's own file and fingerprint order.
  const findings = Object.entries(baseline).flatMap(([file, counts]) => Object.entries(counts)
    .flatMap(([fingerprint, count]) => Array.from({ length: count }, () => ({ file, fingerprint }))))
  return { path, text: `${JSON.stringify(countInventory(findings), null, 2)}\n` }
}

function run(repoRoot: string, check: boolean, prefixes: readonly string[]): number {
  const context: RenameContext = {
    sessionFormatVersion: readSessionFormatVersion(repoRoot),
    pinnedScenarios: readPinnedScenarios(repoRoot),
    version: readRootVersion(repoRoot),
  }
  const candidates = gitLines(repoRoot, ['grep', '-z', '-l', '-F', '-e', 'deepseek-ai', '-e', OLD_COMMAND, '-e', 'DeepSeek Harness', '-e', 'DSH', '--', ...prefixes])
  const writes: PendingWrite[] = []
  let total = 0
  const moves = INVENTORIES.map((): FingerprintMove[] => [])
  for (const file of candidates) {
    if (isSkippedPath(file, context)) continue
    const path = resolve(repoRoot, file)
    const text = readTextFile(path)
    if (text === undefined) continue
    const scoped = renameText(file, text)
    const commanded = isCommandSkippedPath(file, context) ? undefined : renameCommandInMarkdown(scoped.text)
    const commandedText = commanded?.text ?? scoped.text
    const prefixed = isOutputSkippedPath(file, context) ? undefined : renameOutputPrefixes(file, commandedText)
    const prefixedText = prefixed?.text ?? commandedText
    const branded = isProductSkippedPath(file, context) ? undefined : renameProductName(file, prefixedText)
    const brandedText = branded?.text ?? prefixedText
    const copied = isUiCopySkippedPath(file, context) ? undefined : renameUiCopy(file, brandedText)
    const renamed = copied?.text ?? brandedText
    const replacements = scoped.replacements + (commanded?.replacements ?? 0) + (prefixed?.replacements ?? 0)
      + (branded?.replacements ?? 0) + (copied?.replacements ?? 0)
    if (renamed === text) continue
    total += replacements
    INVENTORIES.forEach((inventory, index) => moves[index]?.push(...moveFingerprints(inventory.find, file, text, renamed)))
    console.log(`${String(replacements).padStart(6)}  ${file}`)
    writes.push({ path, text: renamed })
  }
  const verb = check ? 'need' : 'got'
  console.log(`nexcore-rename: ${String(writes.length)} files ${verb} ${String(total)} replacements.`)
  const renamedFiles = writes.length
  INVENTORIES.forEach((inventory, index) => {
    const pending = moves[index] ?? []
    const write = pending.length === 0 ? undefined : moveInventoryAllowances(repoRoot, inventory, pending, check)
    if (write !== undefined) writes.push(write)
  })
  // Writing only after every file and inventory passed its checks leaves the tree unchanged on failure.
  if (!check) for (const { path, text } of writes) writeFileSync(path, text)
  return check && renamedFiles > 0 ? 1 : 0
}

const invokedPath = process.argv[1]
const isMain = invokedPath !== undefined && import.meta.url === pathToFileURL(resolve(invokedPath)).href
if (isMain) {
  const args = process.argv.slice(2)
  const check = args.includes('--check')
  const prefixes = args.filter(arg => arg !== '--check')
  process.exitCode = run(root, check, prefixes)
}
