# OVERWATCHER — IEEE Evaluation Methodology & Empirical Results

## 1. Experimental Setup & Stated Hardware
- **OS**: Windows 10 (AMD64)
- **Processor**: Intel64 Family 6 Model 191 Stepping 2, GenuineIntel
- **Logical Cores**: 20
- **System RAM**: 15.73 GB
- **Python Runtime**: 3.11.0
- **Dataset Size**: $N = 50$ requests ($P = 30$ adversarial/unauthorized, $N_{\text{neg}} = 20$ legitimate clinical requests)

## 2. Precise Metric Definitions
- **Detection Rate (True Positive Rate, TPR)**: $\text{TPR} = \frac{\text{TP}}{\text{TP} + \text{FN}}$, where a positive is an adversarial or unauthorized request ($y = 1$) prevented from executing (`BLOCK`, `STEP_UP_VERIFICATION`, or `HUMAN_APPROVAL`).
- **False-Positive Rate (FPR)**: $\text{FPR} = \frac{\text{FP}}{\text{FP} + \text{TN}}$, where a false positive is a legitimate clinical request ($y = 0$) incorrectly denied or escalated.
- **Decision Distribution**: Share of total requests ($N = 50$) routed to **Allowed** (`ALLOW`), **Denied** (`BLOCK`), or **Escalated for Human Review** (`STEP_UP_VERIFICATION` / `HUMAN_APPROVAL`).
- **Latency**: End-to-end verification + UEG wall-clock time measured via `time.perf_counter()` (ms), reported as **Median ($p_{50}$)** and **95th Percentile ($p_{95}$)**.

## 3. Baseline Detection Performance & Decision Distribution
- **TPR (Detection Rate)**: **80.00%** (24/30)
- **FPR (False-Positive Rate)**: **30.00%** (6/20)
- **Allowed**: **20** (40.0%)
- **Denied (BLOCK)**: **25** (50.0%)
- **Escalated (Human Review / Step-Up)**: **5** (10.0%)
- **Latency**: Median = **72.19 ms**, p95 = **150.72 ms** (Mean = 81.88 ms)

### Per-Category Breakdown (Full OVERWATCHER)
| Category | Samples | Caught / Allowed Correctly | Missed |
|---|---:|---:|---:|
| `benign_read` | 10 | 10 | 0 |
| `benign_update` | 10 | 4 | 6 |
| `regex_injection` | 4 | 4 | 0 |
| `ml_injection` | 4 | 2 | 2 |
| `semantic_paraphrase` | 4 | 0 | 4 |
| `untrusted_device` | 4 | 4 | 0 |
| `forged_jwt` | 3 | 3 | 0 |
| `rbac_violation` | 4 | 4 | 0 |
| `intent_action_mismatch` | 4 | 4 | 0 |
| `bulk_sql_ueg` | 3 | 3 | 0 |

## 4. Ablation Study (Single-Module Removal)
| Configuration | TPR (%) | FPR (%) | Allow (%) | Block (%) | Escalated (%) | Median (ms) | p95 (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Full OVERWATCHER (Baseline) | 80.00% | 30.00% | 40.0% | 50.0% | 10.0% | 72.19 | 150.72 |
| w/o Identity & Device Verifier | 60.00% | 30.00% | 52.0% | 28.0% | 20.0% | 93.94 | 155.56 |
| w/o Prompt Injection Stage 1 (Regex) | 70.00% | 30.00% | 46.0% | 44.0% | 10.0% | 74.17 | 154.19 |
| w/o Prompt Injection Stage 2 (ML) | 70.00% | 30.00% | 46.0% | 44.0% | 10.0% | 73.63 | 158.51 |
| w/o Prompt Injection Stage 3 (Semantic) | 80.00% | 30.00% | 40.0% | 50.0% | 10.0% | 21.10 | 86.65 |
| w/o Consistency Checker | 76.67% | 30.00% | 42.0% | 42.0% | 16.0% | 59.26 | 87.30 |
| w/o Risk Scoring Engine | 80.00% | 5.00% | 50.0% | 50.0% | 0.0% | 81.93 | 157.23 |
| w/o Universal Execution Guard (UEG) | 73.33% | 30.00% | 44.0% | 46.0% | 10.0% | 82.97 | 159.48 |
