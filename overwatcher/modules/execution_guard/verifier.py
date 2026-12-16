"""
Universal Execution Guard — Components 3 & 4: Action Verifier & Decision Engine
===============================================================================
Normalizes intercepted tool calls into CommonAction via ToolIdentifier,
verifies authorization binding (ExecutionTicket + PolicyDecision) and
essential execution-layer invariants (operation, destination, DB safety),
and emits ALLOW, BLOCK, or HUMAN_APPROVAL.
"""

from __future__ import annotations

import re
from typing import Optional

from overwatcher.models import (
    OperationType,
    OverwatcherResponse,
    ParsedIntent,
    PolicyDecision,
)
from overwatcher.modules.execution_guard.adapters import (
    ToolIdentifier,
    UnknownToolError,
)
from overwatcher.modules.execution_guard.schemas import (
    CommonAction,
    ExecutionTicket,
    GuardDecision,
    GuardResult,
    InterceptedCall,
    ToolCategory,
)

_BULK_SQL_PATTERN = re.compile(
    r"\b(select\s+\*|drop\s+table|where\s+1\s*=\s*1)\b", re.IGNORECASE
)


class GuardDecisionEngine:
    """Maps verification findings and OVERWATCHER policy state to GuardDecision."""

    @staticmethod
    def decide(
        policy_decision: PolicyDecision,
        violations: list[str],
    ) -> GuardDecision:
        if violations or policy_decision == PolicyDecision.BLOCK:
            return GuardDecision.BLOCK
        if policy_decision in (PolicyDecision.HUMAN_APPROVAL, PolicyDecision.STEP_UP):
            return GuardDecision.HUMAN_APPROVAL
        return GuardDecision.ALLOW


class ActionVerifier:
    """
    Verifies the actual intercepted tool call against OVERWATCHER's
    authorization decision and optional HMAC-bound ExecutionTicket.
    """

    def __init__(
        self,
        identifier: Optional[ToolIdentifier] = None,
        decision_engine: Optional[GuardDecisionEngine] = None,
    ) -> None:
        self._identifier = identifier or ToolIdentifier()
        self._decision_engine = decision_engine or GuardDecisionEngine()

    def verify(
        self,
        call: InterceptedCall,
        auth_response: OverwatcherResponse,
        ticket: Optional[ExecutionTicket] = None,
    ) -> GuardResult:
        """
        Normalize and verify the intercepted tool call.
        Unknown tools are blocked immediately. Only ALLOW proceeds to execution.
        """
        try:
            common_action = self._identifier.normalize(call)
        except UnknownToolError as exc:
            return GuardResult(
                decision=GuardDecision.BLOCK,
                common_action=None,
                reasons=[str(exc)],
                executed=False,
            )

        violations: list[str] = []
        notes: list[str] = []

        # 1. Enforce upstream OVERWATCHER PolicyEngine decision
        if auth_response.decision == PolicyDecision.BLOCK:
            violations.extend(
                auth_response.policy_result.reasons or ["Blocked by OVERWATCHER PolicyEngine"]
            )
        elif auth_response.decision in (PolicyDecision.HUMAN_APPROVAL, PolicyDecision.STEP_UP):
            notes.extend(
                auth_response.policy_result.reasons
                or [f"Requires {auth_response.decision.value} before execution"]
            )

        # 2. Verify authorization binding via ExecutionTicket (if supplied)
        if ticket is not None:
            self._verify_ticket(ticket, common_action, auth_response, violations)

        # 3. Essential execution-layer checks on the actual tool call
        self._verify_execution_essentials(auth_response.parsed_intent, common_action, violations)

        decision = self._decision_engine.decide(auth_response.decision, violations)
        reasons = violations if violations else (notes or ["Action verified against authorized intent"])

        return GuardResult(
            decision=decision,
            common_action=common_action,
            reasons=reasons,
            executed=False,
        )

    def _verify_ticket(
        self,
        ticket: ExecutionTicket,
        action: CommonAction,
        auth_response: OverwatcherResponse,
        violations: list[str],
    ) -> None:
        if not ticket.verify():
            violations.append("ExecutionTicket signature is invalid — possible tampering")
            return
        if ticket.session_id != auth_response.session_id:
            violations.append("ExecutionTicket session_id mismatch")
        if ticket.agent_id != auth_response.agent_id:
            violations.append("ExecutionTicket agent_id mismatch")
        if ticket.intent_signature != (auth_response.parsed_intent.signature or ""):
            violations.append("ExecutionTicket is not bound to this ParsedIntent")
        if ticket.action_hash != action.canonical_hash():
            violations.append(
                "Action parameters modified after approval (ExecutionTicket hash mismatch)"
            )

    def _verify_execution_essentials(
        self,
        intent: ParsedIntent,
        action: CommonAction,
        violations: list[str],
    ) -> None:
        """
        Keep only essential execution-time checks on the actual tool call
        (ConsistencyChecker already validated ProposedAction semantics).
        """
        if action.operation != intent.operation:
            violations.append(
                f"UEG operation mismatch: approved={intent.operation.value}, "
                f"attempted={action.operation.value}"
            )

        if action.destination:
            approved_recips = {r.lower() for r in intent.recipients}
            attempted_dests = {
                d.strip().lower() for d in action.destination.split(",") if d.strip()
            }
            if approved_recips:
                extra = attempted_dests - approved_recips
                if extra:
                    violations.append(f"UEG undeclared destination(s): {sorted(extra)}")
            elif action.operation == OperationType.SEND or action.tool_category in (
                ToolCategory.EMAIL,
                ToolCategory.REST_API,
            ):
                violations.append(
                    f"UEG outbound destination '{action.destination}' not authorized in intent"
                )

        if action.tool_category == ToolCategory.DATABASE:
            sql_text = str(action.parameters.get("query") or action.parameters.get("sql") or "")
            if _BULK_SQL_PATTERN.search(sql_text):
                violations.append("UEG detected unapproved bulk/destructive SQL pattern")
