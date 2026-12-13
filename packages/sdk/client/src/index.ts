/**
 * TypeScript client SDK for the NexCoreCode Harness runtime: spawn the
 * same-version `nexcore --profile sdk` runtime as a subprocess and drive agent
 * turns over stdio JSON-RPC. `NexCoreCodeHarness` is the high-level run API;
 * `HarnessClient` is the lower-level protocol client. A pure library — it
 * registers nothing on a Cordis context; named profiles and ordered patch
 * files customize the runtime process it spawns.
 *
 * @module @nexcorecode/harness-sdk-client
 */

export { NexCoreCodeHarness, HarnessSession, validatedSessionEvent } from './api.ts'
/** @deprecated Use {@link NexCoreCodeHarness}; this name stays for code written against earlier releases. */
export { NexCoreCodeHarness as DeepSeekHarness } from './api.ts'
export type { RunOptions } from './api.ts'
export {
  HarnessClient,
  RequestTimeoutError,
  SdkProtocolError,
  TransportClosedError,
} from './client.ts'
export type { NotificationSubscription } from './client.ts'
export { JsonRpcResponseError } from '@nexcorecode/harness-sdk-protocol'
export type {
  ContentBlock,
  SdkEncodedImageBlock,
  SdkPromptContentBlock,
  SdkUserQuestionAnswer,
  SdkUserQuestionResult,
  SdkUserQuestionRequest,
  NexCoreCodeHarnessOptions,
  HarnessClientOptions,
  HarnessNotification,
  NotificationFilter,
  RunResult,
} from './types.ts'
/** @deprecated Use {@link NexCoreCodeHarnessOptions}; this name stays for code written against earlier releases. */
export type { NexCoreCodeHarnessOptions as DeepSeekHarnessOptions } from './types.ts'
