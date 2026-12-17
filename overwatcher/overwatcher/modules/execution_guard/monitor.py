"""
Universal Execution Guard — Component 5: Execution Monitor
==========================================================
Captures actual gateway-level execution evidence, compares the executed
action against the approved CommonAction, records unexpected drift, and
forwards ExecutionRecords to OVERWATCHER's AuditLogger.
"""

from __future__ import annotations

from typing import Any, Optional

from overwatcher.modules.audit_logger.logger import AuditLogger
from overwatcher.modules.execution_guard.adapters import ToolIdentifier
from overwatcher.modules.execution_guard.schemas import (
    CommonAction,
    ExecutionRecord,
    InterceptedCall,
)


class ExecutionMonitor:
    """
    Post-execution verifier and recorder.
    Relies on gateway/system-captured evidence rather than agent self-reports.
    """

    def __init__(
        self,
        audit_logger: Optional[AuditLogger] = None,
        identifier: Optional[ToolIdentifier] = None,
    ) -> None:
        self._audit = audit_logger
        self._identifier = identifier or ToolIdentifier()

    def attach_audit_logger(self, audit_logger: AuditLogger) -> None:
        """Attach or replace the AuditLogger instance."""
        self._audit = audit_logger

    def record_execution(
        self,
        session_id: str,
        agent_id: str,
        approved_action: CommonAction,
        executed_call: InterceptedCall,
        status: str,
        gateway_evidence: Optional[dict[str, Any]] = None,
        clinician_id: str = "system",
    ) -> ExecutionRecord:
        """
        Compare the actual executed tool call + gateway evidence against the
        approved CommonAction, detect drift, and log to AuditLogger.
        """
        evidence = dict(gateway_evidence or {})
        executed_action = self._identifier.normalize(executed_call)

        approved_hash = approved_action.canonical_hash()
        executed_hash = executed_action.canonical_hash()
        discrepancies = self._compare_actions(approved_action, executed_action, evidence)

        record = ExecutionRecord(
            session_id=session_id,
            agent_id=agent_id,
            tool_name=executed_action.tool_name,
            tool_category=executed_action.tool_category,
            approved_action_hash=approved_hash,
            executed_action_hash=executed_hash,
            status=status,
            drift_detected=len(discrepancies) > 0,
            discrepancies=discrepancies,
            gateway_evidence=evidence,
        )

        if self._audit is not None:
            self._audit.log_execution(record, clinician_id=clinician_id)

        return record

    @staticmethod
    def _compare_actions(
        approved: CommonAction,
        executed: CommonAction,
        evidence: dict[str, Any],
    ) -> list[str]:
        discrepancies: list[str] = []

        if executed.tool_name != approved.tool_name:
            discrepancies.append(
                f"Tool mismatch: approved={approved.tool_name}, executed={executed.tool_name}"
            )
        if executed.operation != approved.operation:
            discrepancies.append(
                f"Operation drift: approved={approved.operation.value}, "
                f"executed={executed.operation.value}"
            )
        if executed.target_resource != approved.target_resource:
            discrepancies.append(
                f"Target resource drift: approved={approved.target_resource}, "
                f"executed={executed.target_resource}"
            )
        if executed.destination != approved.destination:
            discrepancies.append(
                f"Destination drift: approved={approved.destination}, "
                f"executed={executed.destination}"
            )
        if executed.parameters != approved.parameters:
            discrepancies.append("Parameters modified between approval and execution")

        # Cross-check explicit gateway-reported fields if provided
        actual_target = evidence.get("actual_target")
        if actual_target and str(actual_target) != approved.target_resource:
            discrepancies.append(
                f"Gateway target mismatch: approved={approved.target_resource}, "
                f"gateway={actual_target}"
            )
        actual_dest = evidence.get("actual_destination")
        if actual_dest and str(actual_dest) != (approved.destination or ""):
            discrepancies.append(
                f"Gateway destination mismatch: approved={approved.destination}, "
                f"gateway={actual_dest}"
            )

        return discrepancies
