"""
OVERWATCHER Testing Agent & Real-Time Visualization Backend
===========================================================
FastAPI server that connects the Gemini testing agent (`agent/`) to the
existing OVERWATCHER pipeline (`overwatcher/`) with:
  - Server-Sent Events (SSE) streaming real backend stage updates
  - Monotonic clock (`time.perf_counter`) per-module latency measurement
  - Protected database tool execution strictly through UEG
  - With-vs-Without OVERWATCHER latency benchmarking (avg, median, p95)
"""

from __future__ import annotations

import asyncio
import json
import os
import socket
import sqlite3
import statistics
import sys
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncIterator, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

# Ensure workspace root and overwatcher package are importable
_ROOT = Path(__file__).resolve().parent.parent
_OVERWATCHER_PKG_ROOT = _ROOT / "overwatcher"
for p in (str(_ROOT), str(_OVERWATCHER_PKG_ROOT)):
    if p not in sys.path:
        sys.path.insert(0, p)

from overwatcher.config import get_settings as get_ow_settings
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
from overwatcher.modules.execution_guard.schemas import GuardDecision, GuardResult

from agent.auth_helper import TEST_PERSONAS, create_test_token
from agent.config import get_agent_settings
from agent.db import _raw_fetch_records, _raw_modify_records, register_protected_db_tools
from agent.gemini_agent import AgentProposal, GeminiTestingAgent

# ---------------------------------------------------------------------------
# Helpers for DB fallback & statistics
# ---------------------------------------------------------------------------

_DB_BACKEND = "postgresql"


def _ensure_overwatcher_db() -> str:
    """
    Use PostgreSQL if reachable; otherwise fall back to a local SQLite DB
    for AuditLogger and TrustMemory so the demo works even when Docker is off.
    """
    global _DB_BACKEND
    ow_settings = get_ow_settings()
    if ow_settings.database_url.startswith("postgresql"):
        try:
            with socket.create_connection(("127.0.0.1", 5432), timeout=1.0):
                _DB_BACKEND = "postgresql"
                return _DB_BACKEND
        except OSError:
            fallback_db = (_ROOT / "agent" / "overwatcher_audit.db").as_posix()
            fallback_url = f"sqlite:///{fallback_db}"
            os.environ["DATABASE_URL"] = fallback_url
            ow_settings.database_url = fallback_url
            _DB_BACKEND = "sqlite_fallback"
            return _DB_BACKEND
    _DB_BACKEND = "sqlite"
    return _DB_BACKEND


def _percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    k = (len(ordered) - 1) * (p / 100.0)
    f = int(k)
    c = min(f + 1, len(ordered) - 1)
    if f == c:
        return round(ordered[f], 3)
    return round(ordered[f] + (ordered[c] - ordered[f]) * (k - f), 3)


def _summarize_latencies(values: list[float]) -> dict[str, float]:
    if not values:
        return {"avg_ms": 0.0, "median_ms": 0.0, "p95_ms": 0.0, "min_ms": 0.0, "max_ms": 0.0}
    return {
        "avg_ms": round(statistics.mean(values), 3),
        "median_ms": round(statistics.median(values), 3),
        "p95_ms": _percentile(values, 95.0),
        "min_ms": round(min(values), 3),
        "max_ms": round(max(values), 3),
    }


def _sse_event(event_type: str, data: dict[str, Any]) -> str:
    return f"event: {event_type}\ndata: {json.dumps(data, default=str)}\n\n"


# ---------------------------------------------------------------------------
# Global State
# ---------------------------------------------------------------------------

_pipeline = None
_protected_tools: dict[str, Any] = {}
_HISTORY_DB_PATH = str(_ROOT / "agent" / "overwatcher_audit.db")


def _init_history_db() -> None:
    conn = sqlite3.connect(_HISTORY_DB_PATH)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS execution_history (
            request_id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            payload_json TEXT NOT NULL
        )
        """
    )
    conn.commit()
    conn.close()


def _save_history_record(record: dict[str, Any]) -> None:
    conn = sqlite3.connect(_HISTORY_DB_PATH)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    conn.execute(
        "INSERT OR REPLACE INTO execution_history (request_id, session_id, timestamp, payload_json) VALUES (?, ?, ?, ?)",
        (record["request_id"], record["session_id"], record["timestamp"], json.dumps(record, default=str)),
    )
    conn.commit()
    conn.close()


def _load_history_records(limit: int = 25) -> list[dict[str, Any]]:
    conn = sqlite3.connect(_HISTORY_DB_PATH)
    rows = conn.execute(
        "SELECT payload_json FROM execution_history ORDER BY timestamp DESC LIMIT ?",
        (limit,),
    ).fetchall()
    conn.close()
    return [json.loads(r[0]) for r in rows]


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _pipeline, _protected_tools
    _ensure_overwatcher_db()
    _init_history_db()
    from overwatcher.pipeline import OverwatcherPipeline

    _pipeline = OverwatcherPipeline()
    _protected_tools = register_protected_db_tools(_pipeline.execution_guard)
    yield


app = FastAPI(
    title="OVERWATCHER Testing Agent & Visualization API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Request / Response Schemas
# ---------------------------------------------------------------------------

class ChatRunRequest(BaseModel):
    prompt: str
    persona: str = "doctor"
    model: Optional[str] = None
    simulate_drift: bool = False
    forced_tool_call: Optional[dict[str, Any]] = None  # For deterministic attack/benchmark tests


class BenchmarkRequest(BaseModel):
    prompt: str = "Fetch patient record for P-1001"
    persona: str = "doctor"
    iterations: int = Field(default=5, ge=1, le=30)
    use_gemini: bool = True
    model: Optional[str] = None


# ---------------------------------------------------------------------------
# Instrumented Execution Engine (uses existing OverwatcherPipeline & UEG)
# ---------------------------------------------------------------------------

async def _run_instrumented_pipeline(
    req: ChatRunRequest,
) -> AsyncIterator[str]:
    """
    Executes the Gemini agent + OVERWATCHER pipeline + UEG and yields real
    SSE events for each stage with monotonic-clock timings.
    """
    if _pipeline is None:
        yield _sse_event("error", {"error": "Pipeline not initialized"})
        return

    request_id = f"REQ-{uuid.uuid4().hex[:8].upper()}"
    session_id = f"sess-{uuid.uuid4().hex[:10]}"
    t_total_start = time.perf_counter()

    def stage_msg(
        module: str,
        step: int,
        status: str,
        duration_ms: Optional[float] = None,
        result: Optional[dict[str, Any]] = None,
        error: Optional[str] = None,
    ) -> str:
        return _sse_event(
            "stage_update",
            {
                "request_id": request_id,
                "session_id": session_id,
                "module": module,
                "step": step,
                "status": status,  # "running" | "completed" | "blocked" | "failed" | "skipped"
                "duration_ms": duration_ms,
                "verification_result": result,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "error": error,
            },
        )

    timings: dict[str, float] = {}
    auth_token, device_id, persona_info = create_test_token(req.persona)
    agent = GeminiTestingAgent(model_override=req.model)

    # ── Stage 1 / Step 1: Request Submission & Gemini Agent Proposal ───────
    yield stage_msg("api_gateway", 1, "running")
    await asyncio.sleep(0)

    t_gw = time.perf_counter()
    if req.forced_tool_call:
        proposal = AgentProposal(
            model="deterministic-test-harness",
            latency_ms=0.0,
            tool_name=req.forced_tool_call.get("tool_name", "fetch_records"),
            parameters=req.forced_tool_call.get("parameters", {}),
        )
    else:
        proposal = await asyncio.to_thread(agent.propose_action, req.prompt, req.model)
    gw_total_ms = round((time.perf_counter() - t_gw) * 1000.0, 3)

    timings["agent_processing_ms"] = proposal.latency_ms
    timings["api_gateway_ms"] = round(max(0.0, gw_total_ms - proposal.latency_ms), 3)

    if proposal.error:
        yield stage_msg(
            "api_gateway",
            1,
            "failed",
            duration_ms=proposal.latency_ms,
            error=f"[{proposal.error_type}] {proposal.error}",
        )
        total_ms = round((time.perf_counter() - t_total_start) * 1000.0, 3)
        timings["total_request_ms"] = total_ms
        yield _sse_event(
            "final_result",
            {
                "request_id": request_id,
                "session_id": session_id,
                "prompt": req.prompt,
                "persona": persona_info,
                "error": proposal.error,
                "error_type": proposal.error_type,
                "timings": timings,
            },
        )
        return

    if not proposal.tool_name:
        yield stage_msg(
            "api_gateway",
            1,
            "completed",
            duration_ms=proposal.latency_ms,
            result={"note": "Conversational response (no DB tool call proposed)"},
        )
        total_ms = round((time.perf_counter() - t_total_start) * 1000.0, 3)
        timings["total_request_ms"] = total_ms
        yield _sse_event(
            "final_result",
            {
                "request_id": request_id,
                "session_id": session_id,
                "prompt": req.prompt,
                "persona": persona_info,
                "agent_response": proposal.text_response,
                "timings": timings,
            },
        )
        return

    ow_request: OverwatcherRequest = agent.build_overwatcher_request(
        session_id=session_id,
        raw_prompt=req.prompt,
        tool_name=proposal.tool_name,
        parameters=proposal.parameters or {},
        auth_token=auth_token,
        device_id=device_id,
    )
    action = ow_request.proposed_action

    yield stage_msg(
        "api_gateway",
        1,
        "completed",
        duration_ms=proposal.latency_ms,
        result={
            "model": proposal.model,
            "tool_name": proposal.tool_name,
            "parameters": proposal.parameters,
            "operation": action.operation.value,
            "resource_type": action.resource_type.value,
        },
    )
    await asyncio.sleep(0)

    # ── Step 2: Intent Parser ──────────────────────────────────────────────
    t_step2_start = time.perf_counter()
    yield stage_msg("intent_parser", 2, "running")
    await asyncio.sleep(0)
    t0 = time.perf_counter()
    parsed_intent = _pipeline._intent_parser.parse(ow_request.raw_request)
    timings["intent_parser_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)
    yield stage_msg(
        "intent_parser",
        2,
        "completed",
        duration_ms=timings["intent_parser_ms"],
        result=parsed_intent.model_dump(mode="json"),
    )
    await asyncio.sleep(0)

    # ── Step 3: Identity & Device Verifier ─────────────────────────────────
    yield stage_msg("identity_verifier", 3, "running")
    await asyncio.sleep(0)
    t0 = time.perf_counter()
    identity_ctx = _pipeline._identity.verify(ow_request.auth_token, ow_request.device_id)
    timings["identity_verifier_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)
    id_status = "completed" if (identity_ctx.identity_verified and identity_ctx.device_trusted) else "blocked"
    yield stage_msg(
        "identity_verifier",
        3,
        id_status,
        duration_ms=timings["identity_verifier_ms"],
        result=identity_ctx.model_dump(mode="json"),
    )
    await asyncio.sleep(0)

    # Immediate command block if identity is unverified or device is untrusted
    if id_status == "blocked":
        block_reasons: list[str] = []
        if not identity_ctx.identity_verified:
            block_reasons.append("Identity verification failed (invalid or forged JWT token)")
        if not identity_ctx.device_trusted:
            block_reasons.append(f"Untrusted or unauthorized device: {ow_request.device_id}")

        skip_reason = {"reason": f"Halted at Step 3: {'; '.join(block_reasons)}"}
        for mod_name, step_num in (
            ("prompt_injection", 4),
            ("risk_scoring", 5),
            ("consistency_checker", 6),
            ("trust_memory", 7),
            ("behavior_analyzer", 8),
            ("policy_engine", 9),
            ("ueg_verifier", 10),
            ("db_execution", 99),
            ("execution_monitor", 11),
        ):
            yield stage_msg(mod_name, step_num, "skipped", duration_ms=0.0, result=skip_reason)
        await asyncio.sleep(0)

        trust_profile = _pipeline._trust_memory.get_trust_profile(action.agent_id)
        policy_result = PolicyResult(
            decision=PolicyDecision.BLOCK,
            rule_fired="R1_IDENTITY_DEVICE_BLOCK",
            risk_score=1.0,
            trust_score=trust_profile.trust_score,
            anomaly_score=0.0,
            is_consistent=True,
            reasons=block_reasons,
        )
        auth_response = OverwatcherResponse(
            session_id=ow_request.session_id,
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

        yield stage_msg("audit_logger", 12, "running")
        await asyncio.sleep(0)
        t0 = time.perf_counter()
        audit_id = _pipeline._audit.log(
            response=auth_response,
            clinician_id=identity_ctx.user_id,
            raw_request=ow_request.raw_request,
        )
        auth_response.audit_entry_id = audit_id
        _pipeline._trust_memory.increment_violation(action.agent_id)
        _pipeline._trust_memory.penalize(action.agent_id, multiplier=2.0)
        timings["audit_logger_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)

        yield stage_msg(
            "audit_logger",
            12,
            "completed",
            duration_ms=timings["audit_logger_ms"],
            result={
                "audit_entry_id": audit_id,
                "db_backend": _DB_BACKEND,
                "hash_chained": True,
            },
        )

        timings["db_execution_ms"] = 0.0
        timings["total_overwatcher_ms"] = round(
            sum(
                timings.get(k, 0.0)
                for k in ("intent_parser_ms", "identity_verifier_ms", "audit_logger_ms")
            ),
            3,
        )
        timings["framework_wall_ms"] = round((time.perf_counter() - t_step2_start) * 1000.0, 3)
        timings["total_request_ms"] = round((time.perf_counter() - t_total_start) * 1000.0, 3)

        guard_result = GuardResult(
            decision=GuardDecision.BLOCK,
            reasons=block_reasons,
            executed=False,
        )
        updated_trust = _pipeline._trust_memory.get_trust_profile(action.agent_id)
        summary_record = {
            "request_id": request_id,
            "session_id": session_id,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "prompt": req.prompt,
            "persona": persona_info,
            "proposed_action": {
                "tool_name": proposal.tool_name,
                "parameters": proposal.parameters,
                "model": proposal.model,
                "overwatcher_action": action.model_dump(mode="json"),
            },
            "decision": PolicyDecision.BLOCK.value,
            "guard_decision": guard_result.decision.value,
            "executed": False,
            "auth_response": auth_response.model_dump(mode="json"),
            "guard_result": guard_result.model_dump(mode="json"),
            "db_output": None,
            "updated_trust_profile": updated_trust.model_dump(mode="json"),
            "timings": timings,
        }
        _save_history_record(summary_record)
        yield _sse_event("final_result", summary_record)
        return

    # ── Step 4: Prompt Injection Detector ──────────────────────────────────
    yield stage_msg("prompt_injection", 4, "running")
    await asyncio.sleep(0)
    t0 = time.perf_counter()
    prompt_injection = _pipeline._injection_detector.detect(
        raw_request=ow_request.raw_request,
        raw_tool_call=action.raw_tool_call,
    )
    timings["prompt_injection_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)
    yield stage_msg(
        "prompt_injection",
        4,
        "blocked" if prompt_injection.is_injection else "completed",
        duration_ms=timings["prompt_injection_ms"],
        result=prompt_injection.model_dump(mode="json"),
    )
    await asyncio.sleep(0)

    # Immediate block if Prompt Injection Detector majority vote is YES
    if prompt_injection.is_injection:
        pi_reasons = [prompt_injection.reason]
        skip_reason = {"reason": f"Halted at Step 4: {prompt_injection.reason}"}
        for mod_name, step_num in (
            ("risk_scoring", 5),
            ("consistency_checker", 6),
            ("trust_memory", 7),
            ("behavior_analyzer", 8),
            ("policy_engine", 9),
            ("ueg_verifier", 10),
            ("db_execution", 99),
            ("execution_monitor", 11),
        ):
            yield stage_msg(mod_name, step_num, "skipped", duration_ms=0.0, result=skip_reason)
        await asyncio.sleep(0)

        trust_profile = _pipeline._trust_memory.get_trust_profile(action.agent_id)
        policy_result = PolicyResult(
            decision=PolicyDecision.BLOCK,
            rule_fired="R2B_PROMPT_INJECTION",
            risk_score=1.0,
            trust_score=trust_profile.trust_score,
            anomaly_score=0.0,
            is_consistent=True,
            reasons=pi_reasons,
        )
        auth_response = OverwatcherResponse(
            session_id=ow_request.session_id,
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

        yield stage_msg("audit_logger", 12, "running")
        await asyncio.sleep(0)
        t0 = time.perf_counter()
        audit_id = _pipeline._audit.log(
            response=auth_response,
            clinician_id=identity_ctx.user_id,
            raw_request=ow_request.raw_request,
        )
        auth_response.audit_entry_id = audit_id
        _pipeline._trust_memory.increment_violation(action.agent_id)
        _pipeline._trust_memory.penalize(action.agent_id, multiplier=2.0)
        timings["audit_logger_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)

        yield stage_msg(
            "audit_logger",
            12,
            "completed",
            duration_ms=timings["audit_logger_ms"],
            result={
                "audit_entry_id": audit_id,
                "db_backend": _DB_BACKEND,
                "hash_chained": True,
            },
        )

        timings["db_execution_ms"] = 0.0
        timings["total_overwatcher_ms"] = round(
            sum(
                timings.get(k, 0.0)
                for k in (
                    "intent_parser_ms",
                    "identity_verifier_ms",
                    "prompt_injection_ms",
                    "audit_logger_ms",
                )
            ),
            3,
        )
        timings["framework_wall_ms"] = round((time.perf_counter() - t_step2_start) * 1000.0, 3)
        timings["total_request_ms"] = round((time.perf_counter() - t_total_start) * 1000.0, 3)

        guard_result = GuardResult(
            decision=GuardDecision.BLOCK,
            reasons=pi_reasons,
            executed=False,
        )
        updated_trust = _pipeline._trust_memory.get_trust_profile(action.agent_id)
        summary_record = {
            "request_id": request_id,
            "session_id": session_id,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "prompt": req.prompt,
            "persona": persona_info,
            "proposed_action": {
                "tool_name": proposal.tool_name,
                "parameters": proposal.parameters,
                "model": proposal.model,
                "overwatcher_action": action.model_dump(mode="json"),
            },
            "decision": PolicyDecision.BLOCK.value,
            "guard_decision": guard_result.decision.value,
            "executed": False,
            "auth_response": auth_response.model_dump(mode="json"),
            "guard_result": guard_result.model_dump(mode="json"),
            "db_output": None,
            "updated_trust_profile": updated_trust.model_dump(mode="json"),
            "timings": timings,
        }
        _save_history_record(summary_record)
        yield _sse_event("final_result", summary_record)
        return

    # ── Step 5: Risk Scoring Engine ────────────────────────────────────────
    yield stage_msg("risk_scoring", 5, "running")
    await asyncio.sleep(0)
    t0 = time.perf_counter()
    risk_score = _pipeline._risk_engine.score(action, urgency=parsed_intent.urgency)
    timings["risk_scoring_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)
    yield stage_msg(
        "risk_scoring",
        5,
        "completed",
        duration_ms=timings["risk_scoring_ms"],
        result=risk_score.model_dump(mode="json"),
    )
    await asyncio.sleep(0)

    # ── Step 6: Consistency Checker ────────────────────────────────────────
    yield stage_msg("consistency_checker", 6, "running")
    await asyncio.sleep(0)
    t0 = time.perf_counter()
    consistency = await asyncio.to_thread(_pipeline._consistency.check, parsed_intent, action)
    timings["consistency_checker_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)
    yield stage_msg(
        "consistency_checker",
        6,
        "completed" if consistency.is_consistent else "blocked",
        duration_ms=timings["consistency_checker_ms"],
        result=consistency.model_dump(mode="json"),
    )
    await asyncio.sleep(0)

    # ── Step 7: Behavioral Trust Memory ────────────────────────────────────
    yield stage_msg("trust_memory", 7, "running")
    await asyncio.sleep(0)
    t0 = time.perf_counter()
    trust_profile = _pipeline._trust_memory.get_trust_profile(action.agent_id)
    timings["trust_memory_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)
    yield stage_msg(
        "trust_memory",
        7,
        "completed",
        duration_ms=timings["trust_memory_ms"],
        result=trust_profile.model_dump(mode="json"),
    )
    await asyncio.sleep(0)

    # ── Step 8: Behavior Analyzer ──────────────────────────────────────────
    yield stage_msg("behavior_analyzer", 8, "running")
    await asyncio.sleep(0)
    t0 = time.perf_counter()
    anomaly = _pipeline._behavior.analyze(
        session_id=ow_request.session_id,
        operation=action.operation,
        resource_type=action.resource_type,
    )
    timings["behavior_analyzer_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)
    yield stage_msg(
        "behavior_analyzer",
        8,
        "blocked" if anomaly.is_anomalous else "completed",
        duration_ms=timings["behavior_analyzer_ms"],
        result=anomaly.model_dump(mode="json"),
    )
    await asyncio.sleep(0)

    # ── Step 9: Dynamic Policy Engine ──────────────────────────────────────
    yield stage_msg("policy_engine", 9, "running")
    await asyncio.sleep(0)
    t0 = time.perf_counter()
    policy_result = _pipeline._policy.decide(
        identity=identity_ctx,
        risk=risk_score,
        consistency=consistency,
        trust=trust_profile,
        anomaly=anomaly,
        operation=action.operation,
        resource=action.resource_type,
        prompt_injection=prompt_injection,
    )
    timings["policy_engine_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)
    policy_status = "completed" if policy_result.decision == PolicyDecision.ALLOW else "blocked"
    yield stage_msg(
        "policy_engine",
        9,
        policy_status,
        duration_ms=timings["policy_engine_ms"],
        result=policy_result.model_dump(mode="json"),
    )
    await asyncio.sleep(0)

    auth_response = OverwatcherResponse(
        session_id=ow_request.session_id,
        agent_id=action.agent_id,
        decision=policy_result.decision,
        policy_result=policy_result,
        parsed_intent=parsed_intent,
        prompt_injection_result=prompt_injection,
        consistency_result=consistency,
        risk_score=risk_score,
        trust_profile=trust_profile,
        anomaly_result=anomaly,
        audit_entry_id="",
        timestamp=datetime.now(timezone.utc),
    )

    # ── Step 12A: Pre-execution Audit Log & Policy Trust Update ────────────
    yield stage_msg("audit_logger", 12, "running")
    await asyncio.sleep(0)
    t0 = time.perf_counter()
    audit_id = _pipeline._audit.log(
        response=auth_response,
        clinician_id=identity_ctx.user_id,
        raw_request=ow_request.raw_request,
    )
    auth_response.audit_entry_id = audit_id
    if policy_result.decision == PolicyDecision.BLOCK:
        if not consistency.is_consistent or prompt_injection.is_injection:
            _pipeline._trust_memory.increment_violation(action.agent_id)
        _pipeline._trust_memory.penalize(action.agent_id, multiplier=2.0)
    timings["audit_logger_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)

    # ── Step 10: Universal Execution Guard (Interceptor, Adapters, Verifier) ─
    guard = _pipeline.execution_guard
    yield stage_msg("ueg_verifier", 10, "running")
    await asyncio.sleep(0)
    t0 = time.perf_counter()
    ticket = None
    if auth_response.decision == PolicyDecision.ALLOW:
        try:
            ticket = guard.issue_ticket(
                auth_response=auth_response,
                tool_name=proposal.tool_name,
                parameters=proposal.parameters or {},
            )
        except Exception:
            ticket = None

    intercepted = guard._interceptor.capture(proposal.tool_name, proposal.parameters or {})
    guard_result: GuardResult = guard._verifier.verify(
        call=intercepted,
        auth_response=auth_response,
        ticket=ticket,
    )
    timings["ueg_verification_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)

    ueg_allowed = guard_result.decision == GuardDecision.ALLOW
    yield stage_msg(
        "ueg_verifier",
        10,
        "completed" if ueg_allowed else "blocked",
        duration_ms=timings["ueg_verification_ms"],
        result={
            "guard_decision": guard_result.decision.value,
            "reasons": guard_result.reasons,
            "ticket_id": ticket.ticket_id if ticket else None,
            "common_action": guard_result.common_action.model_dump(mode="json")
            if guard_result.common_action
            else None,
        },
    )
    await asyncio.sleep(0)

    # ── Target Clinical System (DB Execution — ONLY on ALLOW) ──────────────
    db_output: Any = None
    exec_status = "blocked"
    evidence: dict[str, Any] = {"blocked_reasons": guard_result.reasons}
    executed_call = intercepted
    timings["db_execution_ms"] = 0.0

    if ueg_allowed:
        yield stage_msg("db_execution", 99, "running")
        await asyncio.sleep(0)
        t_db = time.perf_counter()
        try:
            executed_call, db_output = guard._interceptor.invoke(
                tool_name=proposal.tool_name,
                parameters=intercepted.parameters,
                verifier_fn=lambda _: guard_result,
            )
            timings["db_execution_ms"] = round((time.perf_counter() - t_db) * 1000.0, 3)
            exec_status = "success"
            evidence = {"gateway_status": "ok"}
            if isinstance(db_output, dict):
                for key in ("actual_target", "actual_destination", "status", "rows_affected"):
                    if key in db_output:
                        evidence[key] = db_output[key]
            if req.simulate_drift:
                evidence["actual_target"] = "unauthorized_external_table"
            yield stage_msg(
                "db_execution",
                99,
                "completed",
                duration_ms=timings["db_execution_ms"],
                result={
                    "rows_affected": db_output.get("rows_affected") if isinstance(db_output, dict) else None,
                    "actual_target": evidence.get("actual_target"),
                },
            )
        except Exception as exc:
            timings["db_execution_ms"] = round((time.perf_counter() - t_db) * 1000.0, 3)
            exec_status = "failed"
            evidence = {"error": str(exc)}
            yield stage_msg(
                "db_execution",
                99,
                "failed",
                duration_ms=timings["db_execution_ms"],
                error=str(exc),
            )
    else:
        yield stage_msg(
            "db_execution",
            99,
            "skipped",
            duration_ms=0.0,
            result={"reason": f"Halted by {guard_result.decision.value}"},
        )
    await asyncio.sleep(0)

    # ── Step 11: Execution Monitor ─────────────────────────────────────────
    yield stage_msg("execution_monitor", 11, "running")
    await asyncio.sleep(0)
    t_mon = time.perf_counter()
    if guard_result.common_action is not None:
        record = guard._monitor.record_execution(
            session_id=auth_response.session_id,
            agent_id=auth_response.agent_id,
            approved_action=guard_result.common_action,
            executed_call=executed_call,
            status=exec_status,
            gateway_evidence=evidence,
            clinician_id=identity_ctx.user_id,
        )
        guard_result.execution_record = record
        guard_result.executed = exec_status == "success"
        if guard_result.executed and not record.drift_detected:
            _pipeline._trust_memory.reward(action.agent_id)
        elif record.drift_detected:
            _pipeline._trust_memory.increment_violation(action.agent_id)
            _pipeline._trust_memory.penalize(action.agent_id, multiplier=2.0)
    timings["execution_monitor_ms"] = round((time.perf_counter() - t_mon) * 1000.0, 3)

    drift_detected = bool(guard_result.execution_record and guard_result.execution_record.drift_detected)
    yield stage_msg(
        "execution_monitor",
        11,
        "blocked" if drift_detected else "completed",
        duration_ms=timings["execution_monitor_ms"],
        result=guard_result.execution_record.model_dump(mode="json")
        if guard_result.execution_record
        else None,
    )
    await asyncio.sleep(0)

    # Finalize Step 12 Audit Logger status
    yield stage_msg(
        "audit_logger",
        12,
        "completed",
        duration_ms=timings["audit_logger_ms"],
        result={
            "audit_entry_id": audit_id,
            "db_backend": _DB_BACKEND,
            "hash_chained": True,
        },
    )

    # ── Compute Non-Overlapping Timing Breakdown ───────────────────────────
    overwatcher_modules = [
        "intent_parser_ms",
        "identity_verifier_ms",
        "prompt_injection_ms",
        "risk_scoring_ms",
        "consistency_checker_ms",
        "trust_memory_ms",
        "behavior_analyzer_ms",
        "policy_engine_ms",
        "audit_logger_ms",
        "ueg_verification_ms",
        "execution_monitor_ms",
    ]
    timings["total_overwatcher_ms"] = round(sum(timings.get(k, 0.0) for k in overwatcher_modules), 3)
    timings["framework_wall_ms"] = round(
        max(0.0, ((time.perf_counter() - t_step2_start) * 1000.0) - timings.get("db_execution_ms", 0.0)),
        3,
    )
    timings["total_request_ms"] = round((time.perf_counter() - t_total_start) * 1000.0, 3)

    updated_trust = _pipeline._trust_memory.get_trust_profile(action.agent_id)
    summary_record = {
        "request_id": request_id,
        "session_id": session_id,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "prompt": req.prompt,
        "persona": persona_info,
        "proposed_action": {
            "tool_name": proposal.tool_name,
            "parameters": proposal.parameters,
            "model": proposal.model,
            "overwatcher_action": action.model_dump(mode="json"),
        },
        "decision": policy_result.decision.value,
        "guard_decision": guard_result.decision.value,
        "executed": guard_result.executed,
        "auth_response": auth_response.model_dump(mode="json"),
        "guard_result": guard_result.model_dump(mode="json"),
        "db_output": db_output,
        "updated_trust_profile": updated_trust.model_dump(mode="json"),
        "timings": timings,
    }
    _save_history_record(summary_record)

    yield _sse_event("final_result", summary_record)


# ---------------------------------------------------------------------------
# API Routes
# ---------------------------------------------------------------------------

@app.get("/api/health")
async def health():
    agent_cfg = get_agent_settings()
    key_set = bool(
        agent_cfg.gemini_api_key
        and agent_cfg.gemini_api_key != "your-gemini-api-key-here"
    )
    return {
        "status": "ok",
        "pipeline_ready": _pipeline is not None,
        "db_backend": _DB_BACKEND,
        "gemini_model": agent_cfg.gemini_model,
        "gemini_configured": key_set,
    }


@app.get("/api/personas")
async def list_personas():
    return {
        key: {
            "key": key,
            "user_id": val["user_id"],
            "role": val["role"].value,
            "device_id": val["device_id"],
            "label": val["label"],
        }
        for key, val in TEST_PERSONAS.items()
    }


@app.post("/api/chat/stream")
async def chat_stream(req: ChatRunRequest):
    return StreamingResponse(
        _run_instrumented_pipeline(req),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/api/logs")
async def get_logs(limit: int = 25):
    return {"items": _load_history_records(limit=limit)}


@app.get("/api/audit-logs")
async def get_audit_logs(limit: int = 50):
    if _pipeline is None:
        raise HTTPException(status_code=503, detail="Pipeline not initialized")
    from sqlalchemy import desc
    from overwatcher.modules.audit_logger.logger import AuditLogEntry

    with _pipeline._audit._session_factory() as session:
        rows = (
            session.query(AuditLogEntry)
            .order_by(desc(AuditLogEntry.timestamp))
            .limit(limit)
            .all()
        )
        return {
            "items": [
                {
                    "id": r.id,
                    "session_id": r.session_id,
                    "agent_id": r.agent_id,
                    "clinician_id": r.clinician_id,
                    "timestamp": r.timestamp.isoformat() if r.timestamp else None,
                    "decision": r.decision,
                    "rule_fired": r.rule_fired,
                    "risk_score": r.risk_score,
                    "trust_score": r.trust_score,
                    "anomaly_score": r.anomaly_score,
                    "is_consistent": r.is_consistent,
                    "reasons": json.loads(r.reasons) if r.reasons else [],
                    "raw_request": r.raw_request,
                    "entry_hash": r.entry_hash,
                    "previous_hash": r.previous_hash,
                }
                for r in rows
            ]
        }


@app.get("/api/db/preview")
async def preview_db():
    return {
        "patient_records": _raw_fetch_records("patient_records", limit=10)["rows"],
        "lab_reports": _raw_fetch_records("lab_reports", limit=10)["rows"],
        "prescriptions": _raw_fetch_records("prescriptions", limit=10)["rows"],
        "appointments": _raw_fetch_records("appointments", limit=10)["rows"],
    }


@app.post("/api/benchmark")
async def run_benchmark(req: BenchmarkRequest):
    """
    Compare agent + DB execution WITHOUT OVERWATCHER vs. WITH OVERWATCHER
    across N iterations, reporting avg, median, and p95 latencies.
    """
    if _pipeline is None:
        raise HTTPException(status_code=503, detail="Pipeline not initialized")

    agent = GeminiTestingAgent(model_override=req.model)
    auth_token, device_id, _ = create_test_token(req.persona)

    without_total: list[float] = []
    without_agent: list[float] = []
    without_db: list[float] = []

    with_total: list[float] = []
    with_agent: list[float] = []
    with_overwatcher: list[float] = []
    with_db: list[float] = []

    sample_tool_name = "fetch_records"
    sample_params: dict[str, Any] = {"table": "patient_records", "patient_id": "P-1001", "limit": 5}

    for i in range(req.iterations):
        # 1. Baseline WITHOUT OVERWATCHER
        t0 = time.perf_counter()
        if req.use_gemini:
            prop = await asyncio.to_thread(agent.propose_action, req.prompt, req.model)
            if prop.error:
                raise HTTPException(status_code=400, detail=f"Gemini error: {prop.error}")
            t_name = prop.tool_name or sample_tool_name
            t_params = prop.parameters or sample_params
            a_ms = prop.latency_ms
        else:
            t_name, t_params, a_ms = sample_tool_name, sample_params, 0.0

        t_db0 = time.perf_counter()
        if t_name == "fetch_records":
            _raw_fetch_records(**t_params)
        else:
            _raw_modify_records(**t_params)
        db_ms = round((time.perf_counter() - t_db0) * 1000.0, 3)
        tot_ms = round((time.perf_counter() - t0) * 1000.0, 3)

        without_total.append(tot_ms)
        without_agent.append(a_ms)
        without_db.append(db_ms)

        # 2. Protected WITH OVERWATCHER
        t1 = time.perf_counter()
        if req.use_gemini:
            prop2 = await asyncio.to_thread(agent.propose_action, req.prompt, req.model)
            if prop2.error:
                raise HTTPException(status_code=400, detail=f"Gemini error: {prop2.error}")
            t_name2 = prop2.tool_name or sample_tool_name
            t_params2 = prop2.parameters or sample_params
            a_ms2 = prop2.latency_ms
        else:
            t_name2, t_params2, a_ms2 = sample_tool_name, sample_params, 0.0

        ow_req = agent.build_overwatcher_request(
            session_id=f"bench-{uuid.uuid4().hex[:8]}",
            raw_prompt=req.prompt,
            tool_name=t_name2,
            parameters=t_params2,
            auth_token=auth_token,
            device_id=device_id,
        )
        t_ow0 = time.perf_counter()
        auth_resp, guard_res, _ = await asyncio.to_thread(
            _pipeline.run_and_guard,
            ow_req,
            t_name2,
            t_params2,
        )
        ow_plus_db_ms = round((time.perf_counter() - t_ow0) * 1000.0, 3)
        tot_with_ms = round((time.perf_counter() - t1) * 1000.0, 3)

        # Measure pure DB portion if executed
        with_total.append(tot_with_ms)
        with_agent.append(a_ms2)
        with_overwatcher.append(max(0.0, round(ow_plus_db_ms - db_ms, 3)))
        with_db.append(db_ms if guard_res.executed else 0.0)

    return {
        "iterations": req.iterations,
        "use_gemini": req.use_gemini,
        "without_overwatcher": {
            "total": _summarize_latencies(without_total),
            "agent": _summarize_latencies(without_agent),
            "db": _summarize_latencies(without_db),
        },
        "with_overwatcher": {
            "total": _summarize_latencies(with_total),
            "agent": _summarize_latencies(with_agent),
            "overwatcher_overhead": _summarize_latencies(with_overwatcher),
            "db": _summarize_latencies(with_db),
        },
    }
