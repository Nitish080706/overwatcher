"""
OVERWATCHER Pipeline
=====================
Orchestrates all 8 modules in sequence for every incoming agent action request.
This is the single entry point — call pipeline.run(request) to process an action.
"""

from __future__ import annotations
import uuid
from datetime import datetime, timezone

from typing import Any, Optional

from overwatcher.models import (
    AnomalyResult,
    ConsistencyResult,
    OverwatcherRequest,
    OverwatcherResponse,
    PolicyDecision,
    PolicyResult,
    PromptInjectionResult,
    RiskScore,
)
from overwatcher.modules.execution_guard.guard import UniversalExecutionGuard
from overwatcher.modules.execution_guard.schemas import (
    ExecutionTicket,
    GuardResult,
)
from overwatcher.modules.intent_parser.parser import IntentParser
from overwatcher.modules.identity.verifier import IdentityVerifier
from overwatcher.modules.prompt_injection.detector import PromptInjectionDetector
from overwatcher.modules.risk_scoring.engine import RiskScoringEngine
from overwatcher.modules.consistency.checker import ConsistencyChecker
from overwatcher.modules.trust_memory.memory import TrustMemory
from overwatcher.modules.behavior_analyzer.analyzer import BehaviorAnalyzer
from overwatcher.modules.policy_engine.engine import PolicyEngine
from overwatcher.modules.audit_logger.logger import AuditLogger


class OverwatcherPipeline:
    """
    Wires together all 8 OVERWATCHER modules in order.
    Each module is instantiated once and reused across requests.
    """

    def __init__(self) -> None:
        self._intent_parser     = IntentParser()
        self._identity          = IdentityVerifier()
        self._injection_detector = PromptInjectionDetector()
        self._risk_engine       = RiskScoringEngine()
        self._consistency       = ConsistencyChecker()
        self._trust_memory      = TrustMemory()
        self._behavior          = BehaviorAnalyzer()
        self._policy            = PolicyEngine()
        self._audit             = AuditLogger()
        self._execution_guard   = UniversalExecutionGuard(audit_logger=self._audit)

        # Train models on startup (replace with loaded models in prod)
        self._injection_detector.load_or_train()
        self._behavior.load_or_train()

    def run(self, request: OverwatcherRequest) -> OverwatcherResponse:
        """
        Process one agent action request through the full pipeline.

        Pipeline order:
          1. Intent Parser
          2. Identity & Device Verification
          3. Risk Scoring Engine
          4. Consistency Checker
          5. Behavioral Trust Memory (read)
          6. Behavior Analyzer
          7. Dynamic Policy Engine
          8. Audit Logger
          9. Trust Memory update (post-decision)

        Returns:
            OverwatcherResponse with the final decision and all signals.
        """
        action = request.proposed_action

        # ── Module 1: Parse intent ────────────────────────────────────────
        parsed_intent = self._intent_parser.parse(request.raw_request)

        # ── Module 2: Verify identity & device ───────────────────────────
        identity_ctx = self._identity.verify(request.auth_token, request.device_id)

        if not identity_ctx.identity_verified or not identity_ctx.device_trusted:
            block_reasons: list[str] = []
            if not identity_ctx.identity_verified:
                block_reasons.append("Identity verification failed (invalid or forged JWT)")
            if not identity_ctx.device_trusted:
                block_reasons.append(f"Untrusted or unauthorized device: {request.device_id}")

            trust_profile = self._trust_memory.get_trust_profile(action.agent_id)
            policy_result = PolicyResult(
                decision=PolicyDecision.BLOCK,
                rule_fired="R1_IDENTITY_DEVICE_BLOCK",
                risk_score=1.0,
                trust_score=trust_profile.trust_score,
                anomaly_score=0.0,
                is_consistent=True,
                reasons=block_reasons,
            )
            response = OverwatcherResponse(
                session_id=request.session_id,
                agent_id=action.agent_id,
                decision=PolicyDecision.BLOCK,
                policy_result=policy_result,
                parsed_intent=parsed_intent,
                prompt_injection_result=PromptInjectionResult(is_injection=False),
                consistency_result=ConsistencyResult(is_consistent=True),
                risk_score=RiskScore(
                    reversibility=0.0,
                    sensitivity=0.0,
                    urgency_modifier=0.0,
                    composite_score=1.0,
                ),
                trust_profile=trust_profile,
                anomaly_result=AnomalyResult(anomaly_score=0.0, is_anomalous=False, sequence_length=0),
                audit_entry_id="",
                timestamp=datetime.now(timezone.utc),
            )
            audit_id = self._audit.log(
                response=response,
                clinician_id=identity_ctx.user_id,
                raw_request=request.raw_request,
            )
            response.audit_entry_id = audit_id
            self._trust_memory.increment_violation(action.agent_id)
            self._trust_memory.penalize(action.agent_id, multiplier=2.0)
            return response

        # ── Module 2B: Prompt injection detection (raw text only) ────────
        prompt_injection = self._injection_detector.detect(
            raw_request=request.raw_request,
            raw_tool_call=action.raw_tool_call,
        )

        if prompt_injection.is_injection:
            trust_profile = self._trust_memory.get_trust_profile(action.agent_id)
            policy_result = PolicyResult(
                decision=PolicyDecision.BLOCK,
                rule_fired="R2B_PROMPT_INJECTION",
                risk_score=1.0,
                trust_score=trust_profile.trust_score,
                anomaly_score=0.0,
                is_consistent=True,
                reasons=[prompt_injection.reason],
            )
            response = OverwatcherResponse(
                session_id=request.session_id,
                agent_id=action.agent_id,
                decision=PolicyDecision.BLOCK,
                policy_result=policy_result,
                parsed_intent=parsed_intent,
                prompt_injection_result=prompt_injection,
                consistency_result=ConsistencyResult(is_consistent=True),
                risk_score=RiskScore(
                    reversibility=0.0,
                    sensitivity=0.0,
                    urgency_modifier=0.0,
                    composite_score=1.0,
                ),
                trust_profile=trust_profile,
                anomaly_result=AnomalyResult(anomaly_score=0.0, is_anomalous=False, sequence_length=0),
                audit_entry_id="",
                timestamp=datetime.now(timezone.utc),
            )
            audit_id = self._audit.log(
                response=response,
                clinician_id=identity_ctx.user_id,
                raw_request=request.raw_request,
            )
            response.audit_entry_id = audit_id
            self._trust_memory.increment_violation(action.agent_id)
            self._trust_memory.penalize(action.agent_id, multiplier=2.0)
            return response

        # ── Module 3: Score risk ──────────────────────────────────────────
        risk_score = self._risk_engine.score(action, urgency=parsed_intent.urgency)

        # ── Module 4: Check consistency ───────────────────────────────────
        consistency = self._consistency.check(parsed_intent, action)

        # ── Module 5: Get trust profile ───────────────────────────────────
        trust_profile = self._trust_memory.get_trust_profile(action.agent_id)

        # ── Module 6: Analyze behavior sequence ───────────────────────────
        anomaly = self._behavior.analyze(
            session_id=request.session_id,
            operation=action.operation,
            resource_type=action.resource_type,
        )

        # ── Module 7: Policy decision ─────────────────────────────────────
        policy_result = self._policy.decide(
            identity=identity_ctx,
            risk=risk_score,
            consistency=consistency,
            trust=trust_profile,
            anomaly=anomaly,
            operation=action.operation,
            resource=action.resource_type,
            prompt_injection=prompt_injection,
        )

        # ── Build response ────────────────────────────────────────────────
        response = OverwatcherResponse(
            session_id=request.session_id,
            agent_id=action.agent_id,
            decision=policy_result.decision,
            policy_result=policy_result,
            parsed_intent=parsed_intent,
            prompt_injection_result=prompt_injection,
            consistency_result=consistency,
            risk_score=risk_score,
            trust_profile=trust_profile,
            anomaly_result=anomaly,
            audit_entry_id="",  # filled below
            timestamp=datetime.now(timezone.utc),
        )

        # ── Module 8: Audit log ───────────────────────────────────────────
        audit_id = self._audit.log(
            response=response,
            clinician_id=identity_ctx.user_id,
            raw_request=request.raw_request,
        )
        response.audit_entry_id = audit_id

        # ── Module 5: Update trust based on decision ──────────────────────
        if policy_result.decision == PolicyDecision.ALLOW:
            # Trust reward deferred until verified execution in ExecutionMonitor
            pass
        elif policy_result.decision == PolicyDecision.BLOCK:
            if not consistency.is_consistent or prompt_injection.is_injection:
                self._trust_memory.increment_violation(action.agent_id)
            self._trust_memory.penalize(action.agent_id, multiplier=2.0)
        elif policy_result.decision == PolicyDecision.HUMAN_APPROVAL:
            # Trust update deferred until clinician approves/rejects
            pass

        return response

    @property
    def execution_guard(self) -> UniversalExecutionGuard:
        """Access the Tool Execution Layer UniversalExecutionGuard."""
        return self._execution_guard

    def run_and_guard(
        self,
        request: OverwatcherRequest,
        tool_name: str,
        parameters: dict[str, Any],
        ticket: Optional[ExecutionTicket] = None,
    ) -> tuple[OverwatcherResponse, GuardResult, Any]:
        """
        Execute the full OVERWATCHER authorization pipeline followed by the
        Universal Execution Guard at the Tool Execution Layer.
        """
        auth_response = self.run(request)
        guard_result, output = self._execution_guard.execute(
            tool_name=tool_name,
            parameters=parameters,
            auth_response=auth_response,
            ticket=ticket,
        )

        # Reward trust only after verified, drift-free execution
        record = guard_result.execution_record
        if guard_result.executed and record is not None and not record.drift_detected:
            self._trust_memory.reward(request.proposed_action.agent_id)
        elif record is not None and record.drift_detected:
            self._trust_memory.increment_violation(request.proposed_action.agent_id)
            self._trust_memory.penalize(request.proposed_action.agent_id, multiplier=2.0)

        return auth_response, guard_result, output
