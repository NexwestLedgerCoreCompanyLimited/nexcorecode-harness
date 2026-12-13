from .api import NexCoreCodeHarness, NexCoreCodeHarnessConfig, RunResult, Session
from .client import HarnessClient, HarnessConfig, UserQuestionHandler
from .errors import SdkProtocolError
from .models import (
    ApprovalRequestParams, ApprovalRequestResult, IncomingRequest, InitializeResponse,
    JsonObject, Notification, ResumeSessionOptions, ServerInfo, UserQuestionAnswer, UserQuestionAnswerItem, UserQuestionRequest,
)

# Names from earlier releases, kept so existing code keeps importing.
DeepSeekHarness = NexCoreCodeHarness
DeepSeekHarnessConfig = NexCoreCodeHarnessConfig

__all__ = [
    "NexCoreCodeHarness",
    "NexCoreCodeHarnessConfig",
    "DeepSeekHarness",
    "DeepSeekHarnessConfig",
    "Session",
    "RunResult",
    "ResumeSessionOptions",
    "HarnessClient",
    "HarnessConfig",
    "UserQuestionHandler",
    "UserQuestionRequest",
    "UserQuestionAnswer",
    "UserQuestionAnswerItem",
    "SdkProtocolError",
    "ApprovalRequestParams",
    "ApprovalRequestResult",
    "IncomingRequest",
    "InitializeResponse",
    "JsonObject",
    "Notification",
    "ServerInfo",
]
