"""
Universal Execution Guard (UEG) — Facade
======================================
Coordinates Interceptor, ToolIdentifier, ActionVerifier, GuardDecisionEngine,
and ExecutionMonitor at the Tool Execution Layer.
"""

from __future__ import annotations

from typing import Any, Callable, Optional

from overwatcher.models import OverwatcherResponse
from overwatcher.modules.audit_logger.logger import AuditLogger
from overwatcher.modules.execution_guard.adapters import ToolIdentifier
from overwatcher.modules.execution_guard.interceptor import (
    ProtectedTool,
    ToolInterceptor,
)
from overwatcher.modules.execution_guard.monitor import ExecutionMonitor
from overwatcher.modules.execution_guard.schemas import (
    ExecutionTicket,
    GuardDecision,
    GuardResult,
    InterceptedCall,
    ToolCategory,
)
from overwatcher.modules.execution_guard.verifier import (
    ActionVerifier,
    GuardDecisionEngine,
)


class UniversalExecutionGuard:
    """
    Tool Execution Layer guard positioned between OVERWATCHER's PolicyEngine
    and external tools/systems.
    """

    def __init__(
        self,
        audit_logger: Optional[AuditLogger] = None,
        identifier: Optional[ToolIdentifier] = None,
    ) -> None:
        self._identifier = identifier or ToolIdentifier()
        self._interceptor = ToolInterceptor()
        self._verifier = ActionVerifier(
            identifier=self._identifier,
            decision_engine=GuardDecisionEngine(),
        )
        self._monitor = ExecutionMonitor(
            audit_logger=audit_logger,
            identifier=self._identifier,
        )

    def register_tool(
        self,
        tool_name: str,
        fn: Callable[..., Any],
        category: Optional[ToolCategory] = None,
        verifier_fn: Optional[Callable[[InterceptedCall], GuardResult]] = None,
    ) -> ProtectedTool:
        """
        Register a protected tool privately inside ToolInterceptor and return
        a guarded ProtectedTool handle.
        """
        if category is not None:
            self._identifier.register_tool_category(tool_name, category)
        return self._interceptor.register_tool(
            tool_name=tool_name,
            fn=fn,
            verifier_fn=verifier_fn,
        )

    def issue_ticket(
        self,
        auth_response: OverwatcherResponse,
        tool_name: str,
        parameters: dict[str, Any],
    ) -> ExecutionTicket:
        """
        Issue an HMAC-signed ExecutionTicket binding OVERWATCHER's decision
        to the exact normalized CommonAction and parameters.
        """
        call = self._interceptor.capture(tool_name, parameters)
        common_action = self._identifier.normalize(call)
        return ExecutionTicket.issue(
            session_id=auth_response.session_id,
            agent_id=auth_response.agent_id,
            decision=auth_response.decision,
            action=common_action,
            intent_signature=auth_response.parsed_intent.signature or "",
        )

    def execute(
        self,
        tool_name: str,
        parameters: dict[str, Any],
        auth_response: OverwatcherResponse,
        ticket: Optional[ExecutionTicket] = None,
        clinician_id: str = "system",
    ) -> tuple[GuardResult, Any]:
        """
        Intercept, verify, and (if ALLOW) execute a protected tool call,
        capturing gateway-level execution evidence in AuditLogger.
        """
        intercepted = self._interceptor.capture(tool_name, parameters)
        guard_result = self._verifier.verify(
            call=intercepted,
            auth_response=auth_response,
            ticket=ticket,
        )

        if guard_result.decision != GuardDecision.ALLOW:
            if guard_result.common_action is not None:
                record = self._monitor.record_execution(
                    session_id=auth_response.session_id,
                    agent_id=auth_response.agent_id,
                    approved_action=guard_result.common_action,
                    executed_call=intercepted,
                    status="blocked",
                    gateway_evidence={"blocked_reasons": guard_result.reasons},
                    clinician_id=clinician_id,
                )
                guard_result.execution_record = record
            return guard_result, None

        # Execute strictly through ToolInterceptor with ALLOW gate
        try:
            executed_call, output = self._interceptor.invoke(
                tool_name=tool_name,
                parameters=intercepted.parameters,
                verifier_fn=lambda _: guard_result,
            )
            status = "success"
            evidence: dict[str, Any] = {"gateway_status": "ok"}
            if isinstance(output, dict):
                for key in ("actual_target", "actual_destination", "status", "rows_affected"):
                    if key in output:
                        evidence[key] = output[key]
        except Exception as exc:
            executed_call = intercepted
            output = None
            status = "failed"
            evidence = {"error": str(exc)}

        record = self._monitor.record_execution(
            session_id=auth_response.session_id,
            agent_id=auth_response.agent_id,
            approved_action=guard_result.common_action,
            executed_call=executed_call,
            status=status,
            gateway_evidence=evidence,
            clinician_id=clinician_id,
        )
        guard_result.executed = status == "success"
        guard_result.execution_record = record
        return guard_result, output
