"""
Universal Execution Guard (UEG) — Common Action & Guard Schemas
=================================================================
Defines the tool-agnostic CommonAction representation, HMAC-bound
ExecutionTicket, InterceptedCall, GuardDecision, GuardResult, and ExecutionRecord.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Optional

from pydantic import BaseModel, Field

from overwatcher.config import get_settings
from overwatcher.models import OperationType, PolicyDecision, ResourceType

settings = get_settings()


class ToolCategory(str, Enum):
    DATABASE    = "database"
    REST_API    = "rest_api"
    EMAIL       = "email"
    FILE_SYSTEM = "file_system"
    SHELL       = "shell"
    UNKNOWN     = "unknown"


class GuardDecision(str, Enum):
    ALLOW          = "allow"
    BLOCK          = "block"
    HUMAN_APPROVAL = "human_approval"


class CommonAction(BaseModel):
    """Tool-agnostic normalized representation of an intercepted tool call."""
    tool_category:   ToolCategory
    tool_name:       str
    operation:       OperationType
    resource_type:   ResourceType
    target_resource: str
    destination:     Optional[str] = None
    patient_id:      Optional[str] = None
    parameters:      dict[str, Any] = Field(default_factory=dict)
    raw_call:        dict[str, Any] = Field(default_factory=dict)

    def canonical_hash(self) -> str:
        """
        Compute a deterministic SHA-256 hash of the action and its exact
        parameters so approval cannot be reused with modified arguments.
        """
        payload = json.dumps(
            {
                "tool_category":   self.tool_category.value,
                "tool_name":       self.tool_name,
                "operation":       self.operation.value,
                "resource_type":   self.resource_type.value,
                "target_resource": self.target_resource,
                "destination":     self.destination,
                "patient_id":      self.patient_id,
                "parameters":      self.parameters,
            },
            sort_keys=True,
            default=str,
        )
        return hashlib.sha256(payload.encode()).hexdigest()


class ExecutionTicket(BaseModel):
    """
    HMAC-SHA256 signed ticket binding OVERWATCHER's PolicyDecision to the
    exact CommonAction hash and signed ParsedIntent signature.
    """
    ticket_id:        str
    session_id:       str
    agent_id:         str
    decision:         PolicyDecision
    action_hash:      str
    intent_signature: str
    issued_at:        datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    signature:        str = ""

    @classmethod
    def issue(
        cls,
        session_id: str,
        agent_id: str,
        decision: PolicyDecision,
        action: CommonAction,
        intent_signature: str,
    ) -> ExecutionTicket:
        """Create and HMAC-sign a ticket bound to the exact CommonAction."""
        ticket = cls(
            ticket_id=str(uuid.uuid4()),
            session_id=session_id,
            agent_id=agent_id,
            decision=decision,
            action_hash=action.canonical_hash(),
            intent_signature=intent_signature,
        )
        ticket.signature = ticket._compute_signature()
        return ticket

    def verify(self) -> bool:
        """Verify ticket integrity using constant-time HMAC comparison."""
        if not self.signature:
            return False
        return hmac.compare_digest(self._compute_signature(), self.signature)

    def _compute_signature(self) -> str:
        payload = json.dumps(
            {
                "ticket_id":        self.ticket_id,
                "session_id":       self.session_id,
                "agent_id":         self.agent_id,
                "decision":         self.decision.value,
                "action_hash":      self.action_hash,
                "intent_signature": self.intent_signature,
                "issued_at":        self.issued_at.isoformat(),
            },
            sort_keys=True,
        )
        return hmac.new(
            settings.secret_key.encode(),
            payload.encode(),
            hashlib.sha256,
        ).hexdigest()


class InterceptedCall(BaseModel):
    """Raw tool invocation captured by the Interceptor before execution."""
    tool_name:      str
    parameters:     dict[str, Any] = Field(default_factory=dict)
    intercepted_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ExecutionRecord(BaseModel):
    """Gateway-level execution evidence recorded by the Execution Monitor."""
    record_id:            str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id:           str
    agent_id:             str
    tool_name:            str
    tool_category:        ToolCategory
    approved_action_hash: str
    executed_action_hash: str
    status:               str  # "success" | "failed" | "blocked"
    drift_detected:       bool = False
    discrepancies:        list[str] = Field(default_factory=list)
    gateway_evidence:     dict[str, Any] = Field(default_factory=dict)
    timestamp:            datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class GuardResult(BaseModel):
    """Final output from the Universal Execution Guard."""
    decision:         GuardDecision
    common_action:    Optional[CommonAction] = None
    reasons:          list[str] = Field(default_factory=list)
    executed:         bool = False
    execution_record: Optional[ExecutionRecord] = None
