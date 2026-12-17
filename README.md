# OVERWATCHER: Verification and Execution Control Framework

> A risk-tiered, intent-aware pre-execution trust verification and execution-control framework for autonomous AI agents in smart healthcare, paired with a Gemini-powered testing agent and real-time pipeline visualization dashboard.

---

## Problem Statement

**Why agents acting for clinicians need intent verification**

LLM-based agents are increasingly deployed to act on a clinician's behalf: reading records, messaging staff, adjusting devices, and calling clinical tools. Because LLM outputs are inherently unpredictable, an agent can issue an incorrect, excessive, or malicious action before anyone reviews it, and in healthcare even a single wrong action can be clinically irreversible. Guarding against this, including prompt injection, requires verifying that every proposed action still matches the clinician's actual intent before it executes.

---

## Abstract

**What we are going to do**

- **OVERWATCHER** is a pre-execution trust verification and execution control framework for AI agents acting for clinicians.
- It decides whether an agent's requested action matches what the clinician actually asked for, and blocks unverified or unsafe tool calls before they reach patient systems.
- **Three core principles:**
  1. Signed clinician intent (HMAC-SHA256 golden intent).
  2. No generative LLMs in the OVERWATCHER decision path (deterministic rules, spaCy, TF-IDF + Logistic Regression, `S-PubMedBert-MS-MARCO`, and `CategoricalHMM`).
  3. Enforcement at the tool execution layer via the **Universal Execution Guard (UEG)**.
- Each request passes a **12-stage pipeline** and receives one of four outcomes: `ALLOW`, `STEP_UP`, `HUMAN_APPROVAL`, or `BLOCK`.

---

## Project Structure

```text
final_year_project/
├── overwatcher/          # Core OVERWATCHER verification framework & UEG
│   └── overwatcher/
│       ├── api/          # Core REST API (/health, /verify, /execute, /trust/{agent_id})
│       ├── modules/      # Intent Parser, Identity, Prompt Injection, Risk, Consistency,
│       │                 # Trust Memory, Behavior Analyzer, Policy Engine, UEG, Audit Logger
│       └── pipeline.py   # OverwatcherPipeline orchestrator
├── agent/                # Gemini testing AI agent & SSE-instrumented backend
│   ├── config.py         # GEMINI_API_KEY, configurable GEMINI_MODEL, timeouts
│   ├── db.py             # Isolated SQLite clinical demo DB (registered privately in UEG)
│   ├── gemini_agent.py   # Google Gemini tool-calling agent (fetch_records, modify_records)
│   ├── auth_helper.py    # Test clinical personas & HS256 JWT generator
│   └── server.py         # FastAPI SSE streaming & latency benchmarking server
└── frontend/             # Dark-mode React + Vite dashboard & real-time architecture map
    └── src/
        ├── App.tsx
        └── components/
            ├── ArchitectureMap.tsx
            ├── ExecutionInspector.tsx
            └── PerformancePanel.tsx
```

---

## 12-Stage Pipeline Architecture

| Stage | Step | Module | Responsibility |
|---|---|---|---|
| **1. Entry & API Layer** | Step 1 | API Gateway + Testing Agent | Receives clinician prompt; Gemini proposes `fetch_records` or `modify_records` |
| **2. Parsing & Identity** | Step 2 | Intent Parser | Extracts `ParsedIntent` (spaCy) & signs Golden Intent (HMAC-SHA256) |
| **2. Parsing & Identity** | Step 3 | Identity & Device Verifier | Validates HS256 JWT, RBAC permissions, and trusted clinical devices |
| **3. Detection & Analysis** | Step 4 | Prompt Injection Detector | Two-stage detector: Regex rules → TF-IDF + Logistic Regression |
| **3. Detection & Analysis** | Step 5 | Risk Scoring Engine | Weighted reversibility, sensitivity, and urgency composite score |
| **3. Detection & Analysis** | Step 6 | Consistency Checker | Verifies Golden Intent HMAC, structural fields, and `S-PubMedBert-MS-MARCO` similarity |
| **3. Detection & Analysis** | Step 7 | Behavioral Trust Memory | Reads persistent per-agent trust score with decay |
| **3. Detection & Analysis** | Step 8 | Behavior Analyzer | `CategoricalHMM` session sequence anomaly detection |
| **4. Policy Decision Gate** | Step 9 | Dynamic Policy Engine | Evaluates rules `R1`–`R9` → `ALLOW`, `STEP_UP`, `HUMAN_APPROVAL`, or `BLOCK` |
| **5. Universal Execution Guard** | Step 10 | Interceptor, Adapters & Verifier | Wraps tools (`ProtectedTool`), normalizes to `CommonAction`, checks `ExecutionTicket` & SQL safety |
| **Terminal Target** | — | Target Clinical Systems | Executes `fetch_records` / `modify_records` **only on `ALLOW`** |
| **5. Universal Execution Guard** | Step 11 | Execution Monitor | Captures gateway evidence, detects post-approval drift, gates trust rewards |
| **6. Audit & Trust Update** | Step 12 | Audit Logger & Trust Update | Persists SHA-256 hash-chained `audit_logs` (PostgreSQL / SQLite WAL fallback) |

---

## Key Features

- **Strict Execution Boundary**: The Gemini agent has zero direct database credentials or raw SQLite handles—all database tools are registered privately inside `ToolInterceptor` and gated by `UniversalExecutionGuard`.
- **Real-Time Architecture Visualization**: Streams actual backend `stage_update` and `final_result` Server-Sent Events (`/api/chat/stream`) to highlight active, completed, blocked, and skipped modules live.
- **Monotonic Performance Instrumentation**: Uses `time.perf_counter()` on the backend to separate Gemini API latency, per-module OVERWATCHER latencies (measured from Step 2 through Step 12), UEG verification time, and database execution time.
- **With vs. Without OVERWATCHER Benchmarking**: `/api/benchmark` runs multi-iteration comparisons reporting average, median, and p95 latencies.
- **Persistent Hash-Chained Audit Trail**: Resumes the SHA-256 hash chain across restarts and stores execution history in SQLite WAL mode (or PostgreSQL when running).

---

## Quick Start

### 1. Configure Environment Variables

Copy `agent/.env.example` to `agent/.env` and set your Gemini API key:

```env
GEMINI_API_KEY=your-actual-gemini-api-key
GEMINI_MODEL=gemini-2.5-flash
```

*(Optional)* Start PostgreSQL and Redis via Docker if you want PostgreSQL instead of the automatic SQLite WAL fallback:

```powershell
cd overwatcher
docker-compose up -d postgres redis
```

### 2. Install Dependencies

```powershell
# Python dependencies (inside overwatcher/venv)
N:\Projects\final_year_project\overwatcher\venv\Scripts\pip.exe install -r overwatcher\requirements.txt
N:\Projects\final_year_project\overwatcher\venv\Scripts\pip.exe install google-genai

# Frontend dependencies
cd frontend
npm install
```

### 3. Run the Backend & Frontend

Terminal 1 — Start the SSE-instrumented backend (`port 8001`):

```powershell
N:\Projects\final_year_project\overwatcher\venv\Scripts\uvicorn.exe agent.server:app --host 127.0.0.1 --port 8001
```

Terminal 2 — Start the frontend dashboard (`port 5173`):

```powershell
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser to test legitimate clinical queries, unauthorized roles, prompt injections, bulk SQL attacks, execution drift, and latency benchmarks.
