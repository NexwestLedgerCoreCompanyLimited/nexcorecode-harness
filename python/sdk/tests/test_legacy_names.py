# SPDX-License-Identifier: LicenseRef-NexCoreCode-1.1
# Copyright (c) 2026 Nexwest Ledger Core Company Limited
"""The SDK keeps the class names of earlier releases as aliases of the current ones."""

import nexcorecode_harness
from nexcorecode_harness import DeepSeekHarness, DeepSeekHarnessConfig, NexCoreCodeHarness, NexCoreCodeHarnessConfig


def test_legacy_names_are_the_current_classes() -> None:
    assert DeepSeekHarness is NexCoreCodeHarness
    assert DeepSeekHarnessConfig is NexCoreCodeHarnessConfig
    assert {"DeepSeekHarness", "DeepSeekHarnessConfig"} <= set(nexcorecode_harness.__all__)
