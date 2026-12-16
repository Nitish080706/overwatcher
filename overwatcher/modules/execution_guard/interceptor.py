"""
Universal Execution Guard — Component 1: Interceptor
====================================================
Captures every AI agent tool invocation before it executes, extracts the
tool name and input parameters, and prevents direct unverified execution.
"""

from __future__ import annotations

import copy
from typing import Any, Callable, Optional

from overwatcher.modules.execution_guard.schemas import (
    GuardDecision,
    GuardResult,
    InterceptedCall,
)


class DirectExecutionBlockedError(PermissionError):
    """Raised whenever an agent attempts unverified or unauthorized tool execution."""

    def __init__(self, message: str, decision: GuardDecision = GuardDecision.BLOCK) -> None:
        super().__init__(message)
        self.decision = decision


class ProtectedTool:
    """
    Guarded callable handle exposed to the AI agent.
    Keeps the underlying tool function private inside ToolInterceptor so the
    agent cannot bypass verification.
    """

    def __init__(
        self,
        tool_name: str,
        interceptor: ToolInterceptor,
        verifier_fn: Optional[Callable[[InterceptedCall], GuardResult]] = None,
    ) -> None:
        self.tool_name = tool_name
        self._interceptor = interceptor
        self._verifier_fn = verifier_fn

    def __call__(self, **kwargs: Any) -> Any:
        _, result = self._interceptor.invoke(
            tool_name=self.tool_name,
            parameters=kwargs,
            verifier_fn=self._verifier_fn,
        )
        return result


class ToolInterceptor:
    """
    Central gatekeeper for all protected tool invocations.
    Raw tool callables are stored privately and cannot be executed without
    a GuardDecision.ALLOW result from the verifier.
    """

    def __init__(self) -> None:
        self._registry: dict[str, Callable[..., Any]] = {}

    def register_tool(
        self,
        tool_name: str,
        fn: Callable[..., Any],
        verifier_fn: Optional[Callable[[InterceptedCall], GuardResult]] = None,
    ) -> ProtectedTool:
        """
        Register a tool privately and return a guarded ProtectedTool handle
        for the AI agent to call.
        """
        self._registry[tool_name] = fn
        return ProtectedTool(
            tool_name=tool_name,
            interceptor=self,
            verifier_fn=verifier_fn,
        )

    def is_registered(self, tool_name: str) -> bool:
        return tool_name in self._registry

    def capture(self, tool_name: str, parameters: dict[str, Any]) -> InterceptedCall:
        """
        Capture the tool name and a deep copy of its parameters prior to
        verification so later mutations cannot alter the inspected arguments.
        """
        return InterceptedCall(
            tool_name=tool_name,
            parameters=copy.deepcopy(parameters),
        )

    def invoke(
        self,
        tool_name: str,
        parameters: dict[str, Any],
        verifier_fn: Optional[Callable[[InterceptedCall], GuardResult]] = None,
    ) -> tuple[InterceptedCall, Any]:
        """
        Intercept a tool invocation, enforce pre-execution verification, and
        only execute the underlying tool when GuardDecision.ALLOW is returned.
        """
        if not self.is_registered(tool_name):
            raise DirectExecutionBlockedError(
                f"Tool '{tool_name}' is not registered in ToolInterceptor",
                decision=GuardDecision.BLOCK,
            )

        if verifier_fn is None:
            raise DirectExecutionBlockedError(
                f"Direct execution of '{tool_name}' blocked: no verification gate attached",
                decision=GuardDecision.BLOCK,
            )

        intercepted = self.capture(tool_name, parameters)
        guard_result = verifier_fn(intercepted)

        if guard_result.decision != GuardDecision.ALLOW:
            reasons = "; ".join(guard_result.reasons) or "Unauthorized tool invocation"
            raise DirectExecutionBlockedError(
                f"Execution of '{tool_name}' denied ({guard_result.decision.value}): {reasons}",
                decision=guard_result.decision,
            )

        fn = self._registry[tool_name]
        output = fn(**copy.deepcopy(intercepted.parameters))
        return intercepted, output
