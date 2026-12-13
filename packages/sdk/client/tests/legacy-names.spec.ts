// SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
// Copyright (c) 2026 Nexwest Ledger Core Company Limited
/** The SDK keeps the class name of earlier releases as an alias of the current one. */
import { expect, it } from 'vitest'
import { DeepSeekHarness, NexCoreCodeHarness } from '../src/index.ts'

it('exports DeepSeekHarness as the same class as NexCoreCodeHarness', () => {
  expect(DeepSeekHarness).toBe(NexCoreCodeHarness)
})
