# OVERWATCHER

> A risk-tiered, intent-aware trust verification and execution-control framework for autonomous AI agents in smart healthcare.

## Architecture Overview

OVERWATCHER sits between the clinician/AI agent and external clinical systems. It authorizes every action through a multi-stage verification pipeline and enforces that decision at the **Tool Execution Layer** via the **Universal Execution Guard (UEG)**.

```text
Clinician Request + Agent ProposedAction + Tool Call
       │
       ▼
[1. Intent Parser]               → Extracts structured ParsedIntent + HMAC-SHA256 golden intent
       │
       ▼
[2. Identity & Device Verify]    → JWT validation + RBAC lookup + device trust check
       │
       ▼
[3. Prompt Injection Detector]   → Regex rules → TF-IDF + Logistic Regression (raw text & tool call)
       │
       ▼
[4. Risk Scoring Engine]         → Reversibility + Sensitivity + Urgency composite score
       │
       ▼
[5. Consistency Checker]         → Golden intent HMAC verify + structural & PubMedBert semantic check
       │
       ▼
[6. Behavioral Trust Memory]     → Reads persistent per-agent trust score (PostgreSQL, w/ decay)
       │
       ▼
[7. Behavior Analyzer]           → CategoricalHMM sequence anomaly detection
       │
       ▼
[8. Dynamic Policy Engine]       → Evaluates rules R1–R9 → ALLOW / STEP_UP / HUMAN_APPROVAL / BLOCK
       │
       ▼
[9. Universal Execution Guard]   → Interceptor → Tool Identifier (DB/REST/Email/FS) → Action Verifier → Decision Engine
       │
       ▼ (ALLOW only)
  External Tool / System
       │
       ▼
[10. Execution Monitor]          → Captures gateway evidence & checks executed vs. approved drift
       │
       ▼
[11. Audit Logger & Trust Update]→ SHA-256 hash-chained audit logs + post-execution trust reward/penalty
```

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Liveness probe |
| `POST` | `/verify` | Runs the authorization pipeline (`1–8`) and logs the policy decision |
| `POST` | `/execute` | Runs full authorization (`1–8`) followed by **UEG** tool execution & monitoring (`9–11`) |
| `GET` | `/trust/{agent_id}` | Retrieves the persistent `TrustProfile` for an agent |

## Modules

| Module | Path | Responsibility |
|---|---|---|
| Intent Parser | `overwatcher/modules/intent_parser/` | Extracts `ParsedIntent` (spaCy NER/Matcher) and signs it with HMAC-SHA256 |
| Identity & Device | `overwatcher/modules/identity/` | Decodes HS256 JWT (`python-jose`), maps RBAC permissions, checks `KNOWN_DEVICES` |
| Prompt Injection Detector | `overwatcher/modules/prompt_injection/` | Two-stage raw-text detector: Regex rules → TF-IDF + Logistic Regression |
| Risk Scoring | `overwatcher/modules/risk_scoring/` | Deterministic weighted score over `ACTION_TAXONOMY` + `URGENCY_MODIFIER` |
| Consistency Checker | `overwatcher/modules/consistency/` | Verifies golden intent HMAC, structural fields, and `S-PubMedBert-MS-MARCO` similarity |
| Trust Memory | `overwatcher/modules/trust_memory/` | PostgreSQL persistent per-agent trust score with decay and hash-chained `TrustEvent`s |
| Behavior Analyzer | `overwatcher/modules/behavior_analyzer/` | In-memory session sliding window scored by `hmmlearn.CategoricalHMM` |
| Policy Engine | `overwatcher/modules/policy_engine/` | Deterministic priority rules (`R1`–`R9`) returning `ALLOW`, `STEP_UP`, `HUMAN_APPROVAL`, or `BLOCK` |
| Universal Execution Guard | `overwatcher/modules/execution_guard/` | `ToolInterceptor`, `ToolIdentifier` (Database, REST API, Email, FileSystem adapters), `ActionVerifier`, `GuardDecisionEngine`, and `ExecutionMonitor` |
| Audit Logger | `overwatcher/modules/audit_logger/` | Append-only PostgreSQL `audit_logs` with SHA-256 hash chaining + `structlog` |

## Universal Execution Guard (UEG)

The **Universal Execution Guard** (`overwatcher/modules/execution_guard/`) enforces authorization at the **Tool Execution Layer**:

- **Interceptor (`interceptor.py`)**: Wraps protected tools (`ProtectedTool`) so agents cannot invoke underlying functions directly without passing verification.
- **Tool Identifier & Adapters (`adapters.py`)**: Normalizes tool calls into a uniform `CommonAction` schema across **Database**, **REST API**, **Email**, and **FileSystem** tools. Unrecognized tools raise `UnknownToolError` and are blocked.
- **Action Verifier & Decision Engine (`verifier.py`)**: Verifies `PolicyDecision`, `ExecutionTicket` HMAC parameter binding, and essential execution-layer invariants (`operation`, `destination`, SQL safety), emitting `ALLOW`, `BLOCK`, or `HUMAN_APPROVAL`.
- **Execution Monitor (`monitor.py`)**: Captures gateway-level execution evidence, detects post-approval/execution drift, logs `ExecutionRecord`s to `AuditLogger`, and gates `TrustMemory.reward()` on verified, drift-free execution.

## Tech Stack

- **Language & API**: Python 3.11+, FastAPI, Uvicorn, Pydantic v2, `pydantic-settings`
- **NLP**: spaCy (`en_core_web_trf` / `en_core_web_md`)
- **Embeddings & ML**: `sentence-transformers` (`pritamdeka/S-PubMedBert-MS-MARCO`), PyTorch, HuggingFace `transformers`, `scikit-learn` (TF-IDF, Logistic Regression, cosine similarity), `hmmlearn` (`CategoricalHMM`), NumPy
- **Auth & Crypto**: `python-jose` (JWT), `hmac` & `hashlib` (HMAC-SHA256, SHA-256)
- **Persistence & Logging**: PostgreSQL (`SQLAlchemy`, `psycopg2-binary`), `structlog`, Docker / Docker Compose

## Quick Start

```bash
# 1. Create virtual environment
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # Linux/Mac

# 2. Install dependencies
pip install -r requirements.txt

# 3. Download spaCy model
python -m spacy download en_core_web_md

# 4. Set up environment variables
cp .env.example .env
# Edit .env with your PostgreSQL credentials and SECRET_KEY

# 5. Start PostgreSQL
docker-compose up -d postgres

# 6. Start the API server (tables are auto-created at startup)
uvicorn overwatcher.api.main:app --reload --port 8000
```

## No Generative LLM Policy

This framework does **not** use any generative LLM (no OpenAI, Anthropic, or hosted inference APIs).
All models run **locally and offline** for HIPAA compliance, determinism, and auditability.
