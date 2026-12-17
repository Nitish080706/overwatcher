"""
OVERWATCHER FastAPI Application
=================================
Exposes the OVERWATCHER pipeline as a REST API.
The agent calls POST /verify before executing any action.
"""

from contextlib import asynccontextmanager

from typing import Any, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from overwatcher.config import get_settings
from overwatcher.models import (
    OverwatcherRequest,
    OverwatcherResponse,
    PolicyDecision,
)
from overwatcher.modules.execution_guard.schemas import (
    ExecutionTicket,
    GuardResult,
)
from overwatcher.pipeline import OverwatcherPipeline

settings = get_settings()

# Pipeline is initialized once at startup (loads spaCy, embedding model, etc.)
_pipeline: OverwatcherPipeline | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _pipeline
    _pipeline = OverwatcherPipeline()
    yield
    # Cleanup on shutdown if needed


app = FastAPI(
    title="OVERWATCHER",
    description=(
        "Risk-tiered, intent-aware trust verification framework "
        "for autonomous AI agents in smart healthcare."
    ),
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
# Routes
# ---------------------------------------------------------------------------

@app.get("/health", tags=["System"])
async def health_check():
    """Liveness probe."""
    return {"status": "ok", "service": "OVERWATCHER"}


@app.post(
    "/verify",
    response_model=OverwatcherResponse,
    tags=["Pipeline"],
    summary="Verify an agent action before execution",
)
async def verify_action(request: OverwatcherRequest) -> OverwatcherResponse:
    """
    Main endpoint. The AI agent calls this BEFORE executing any action.

    - **ALLOW**: Agent may proceed immediately.
    - **STEP_UP_VERIFICATION**: Agent must re-confirm identity/context.
    - **HUMAN_APPROVAL**: A clinician must explicitly approve before execution.
    - **BLOCK**: Action is halted — do not execute.
    """
    if _pipeline is None:
        raise HTTPException(status_code=503, detail="Pipeline not initialized")

    response = _pipeline.run(request)
    return response


class ExecuteToolRequest(BaseModel):
    """Request body for verifying and executing a protected tool through UEG."""
    overwatcher_request: OverwatcherRequest
    tool_name: str
    parameters: dict[str, Any] = Field(default_factory=dict)
    ticket: Optional[ExecutionTicket] = None


class ExecuteToolResponse(BaseModel):
    """Combined authorization + Universal Execution Guard result."""
    auth_response: OverwatcherResponse
    guard_result: GuardResult
    output: Any = None


@app.post(
    "/execute",
    response_model=ExecuteToolResponse,
    tags=["Execution Guard"],
    summary="Authorize an action and execute it through the Universal Execution Guard",
)
async def execute_protected_tool(payload: ExecuteToolRequest) -> ExecuteToolResponse:
    """
    Runs the OVERWATCHER authorization pipeline and enforces the decision
    at the Tool Execution Layer via UniversalExecutionGuard.
    """
    if _pipeline is None:
        raise HTTPException(status_code=503, detail="Pipeline not initialized")

    auth_response, guard_result, output = _pipeline.run_and_guard(
        request=payload.overwatcher_request,
        tool_name=payload.tool_name,
        parameters=payload.parameters,
        ticket=payload.ticket,
    )
    return ExecuteToolResponse(
        auth_response=auth_response,
        guard_result=guard_result,
        output=output,
    )


@app.get(
    "/trust/{agent_id}",
    tags=["Trust Memory"],
    summary="Get current trust profile for an agent",
)
async def get_trust_profile(agent_id: str):
    """Retrieve the persistent trust score for a given agent."""
    if _pipeline is None:
        raise HTTPException(status_code=503, detail="Pipeline not initialized")

    profile = _pipeline._trust_memory.get_trust_profile(agent_id)
    return profile
