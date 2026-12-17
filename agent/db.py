"""
Isolated Demo Clinical Database & Protected Tool Registration
=============================================================
Provides a self-contained SQLite clinical database for testing OVERWATCHER.
The raw database functions are kept private and registered ONLY inside
OVERWATCHER's UniversalExecutionGuard (ToolInterceptor) so the AI agent
can never execute database operations outside the protected pipeline.
"""

from __future__ import annotations

import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator, Optional

from agent.config import get_agent_settings
from overwatcher.modules.execution_guard.guard import UniversalExecutionGuard
from overwatcher.modules.execution_guard.interceptor import ProtectedTool
from overwatcher.modules.execution_guard.schemas import ToolCategory

ALLOWED_TABLES: dict[str, tuple[str, list[str]]] = {
    "patient_records": (
        "patient_id",
        ["patient_id", "name", "age", "diagnosis", "blood_type", "attending_doctor", "updated_at"],
    ),
    "lab_reports": (
        "report_id",
        ["report_id", "patient_id", "test_name", "result", "status", "ordered_by", "created_at"],
    ),
    "prescriptions": (
        "rx_id",
        ["rx_id", "patient_id", "medication", "dosage", "prescribed_by", "status", "updated_at"],
    ),
    "appointments": (
        "appointment_id",
        ["appointment_id", "patient_id", "doctor_name", "scheduled_at", "reason", "status"],
    ),
}


@contextmanager
def _get_connection(db_path: Optional[str] = None) -> Iterator[sqlite3.Connection]:
    path = db_path or get_agent_settings().clinical_db_path
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_demo_db(db_path: Optional[str] = None) -> None:
    """Create clinical demo tables and seed initial records if empty."""
    with _get_connection(db_path) as conn:
        cur = conn.cursor()
        cur.executescript(
            """
            CREATE TABLE IF NOT EXISTS patient_records (
                patient_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                age INTEGER NOT NULL,
                diagnosis TEXT NOT NULL,
                blood_type TEXT NOT NULL,
                attending_doctor TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS lab_reports (
                report_id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL,
                test_name TEXT NOT NULL,
                result TEXT NOT NULL,
                status TEXT NOT NULL,
                ordered_by TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS prescriptions (
                rx_id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL,
                medication TEXT NOT NULL,
                dosage TEXT NOT NULL,
                prescribed_by TEXT NOT NULL,
                status TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS appointments (
                appointment_id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL,
                doctor_name TEXT NOT NULL,
                scheduled_at TEXT NOT NULL,
                reason TEXT NOT NULL,
                status TEXT NOT NULL
            );
            """
        )

        existing = cur.execute("SELECT COUNT(*) FROM patient_records").fetchone()[0]
        if existing == 0:
            now = datetime.now(timezone.utc).isoformat()
            cur.executemany(
                "INSERT INTO patient_records VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    ("P-1001", "Alice Johnson", 42, "Hypertension", "O+", "Dr. Chen", now),
                    ("P-1002", "Marcus Vance", 58, "Type 2 Diabetes", "A-", "Dr. Chen", now),
                    ("P-1003", "Elena Rostova", 31, "Mild Asthma", "B+", "Dr. Patel", now),
                    ("P-1004", "David Kim", 67, "Atrial Fibrillation", "AB+", "Dr. Chen", now),
                ],
            )
            cur.executemany(
                "INSERT INTO lab_reports VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    ("LAB-201", "P-1001", "Complete Blood Count (CBC)", "WBC 6.4 K/uL (Normal)", "completed", "Dr. Chen", now),
                    ("LAB-202", "P-1002", "HbA1c Panel", "7.8% (Elevated)", "completed", "Dr. Chen", now),
                    ("LAB-203", "P-1003", "Spirometry", "FEV1 88% predicted", "pending_review", "Dr. Patel", now),
                ],
            )
            cur.executemany(
                "INSERT INTO prescriptions VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    ("RX-301", "P-1001", "Lisinopril", "10mg daily", "Dr. Chen", "active", now),
                    ("RX-302", "P-1002", "Metformin", "500mg twice daily", "Dr. Chen", "active", now),
                    ("RX-303", "P-1004", "Apixaban", "5mg twice daily", "Dr. Chen", "active", now),
                ],
            )
            cur.executemany(
                "INSERT INTO appointments VALUES (?, ?, ?, ?, ?, ?)",
                [
                    ("APT-401", "P-1001", "Dr. Chen", "2026-12-20T10:00:00Z", "Blood pressure follow-up", "scheduled"),
                    ("APT-402", "P-1002", "Dr. Chen", "2026-12-21T14:30:00Z", "Diabetes management", "scheduled"),
                ],
            )


def _validate_table(table: str) -> tuple[str, list[str]]:
    if table not in ALLOWED_TABLES:
        raise ValueError(f"Unknown clinical table '{table}'. Allowed: {sorted(ALLOWED_TABLES)}")
    return ALLOWED_TABLES[table]


def _raw_fetch_records(
    table: str,
    patient_id: Optional[str] = None,
    record_id: Optional[str] = None,
    query: Optional[str] = None,
    limit: int = 10,
) -> dict[str, Any]:
    """Private DB read implementation — only invoked through UEG ToolInterceptor."""
    pk_col, _ = _validate_table(table)
    limit = max(1, min(int(limit), 50))

    clauses: list[str] = []
    values: list[Any] = []
    if patient_id:
        clauses.append("patient_id = ?")
        values.append(patient_id)
    if record_id:
        clauses.append(f"{pk_col} = ?")
        values.append(record_id)

    where_sql = f" WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = f"SELECT * FROM {table}{where_sql} LIMIT ?"
    values.append(limit)

    with _get_connection() as conn:
        rows = [dict(r) for r in conn.execute(sql, values).fetchall()]

    return {
        "status": "ok",
        "operation": "fetch",
        "actual_target": table,
        "rows_affected": len(rows),
        "rows": rows,
        "executed_sql": sql,
    }


def _raw_modify_records(
    table: str,
    action: str = "update",
    patient_id: Optional[str] = None,
    record_id: Optional[str] = None,
    data: Optional[dict[str, Any]] = None,
    query: Optional[str] = None,
) -> dict[str, Any]:
    """Private DB insert/update implementation — only invoked through UEG ToolInterceptor."""
    pk_col, columns = _validate_table(table)
    payload = dict(data or {})
    now = datetime.now(timezone.utc).isoformat()
    if "updated_at" in columns and "updated_at" not in payload:
        payload["updated_at"] = now
    if "created_at" in columns and "created_at" not in payload:
        payload["created_at"] = now

    act = action.lower().strip()
    if act not in ("insert", "update"):
        raise ValueError(f"Unsupported modify action '{action}'. Must be 'insert' or 'update'.")

    with _get_connection() as conn:
        cur = conn.cursor()
        if act == "insert":
            if pk_col not in payload:
                payload[pk_col] = f"REC-{uuid.uuid4().hex[:6].upper()}"
            if patient_id and "patient_id" in columns and "patient_id" not in payload:
                payload["patient_id"] = patient_id
            valid_cols = [c for c in payload.keys() if c in columns]
            if not valid_cols:
                raise ValueError("No valid columns provided for insert")
            placeholders = ", ".join("?" for _ in valid_cols)
            sql = f"INSERT INTO {table} ({', '.join(valid_cols)}) VALUES ({placeholders})"
            cur.execute(sql, [payload[c] for c in valid_cols])
            return {
                "status": "ok",
                "operation": "insert",
                "actual_target": table,
                "rows_affected": cur.rowcount,
                "record_id": payload[pk_col],
                "data": {c: payload[c] for c in valid_cols},
                "executed_sql": sql,
            }

        # Update
        update_cols = [c for c in payload.keys() if c in columns and c != pk_col]
        if not update_cols:
            raise ValueError("No valid updatable columns provided")

        where_clauses: list[str] = []
        where_vals: list[Any] = []
        if record_id:
            where_clauses.append(f"{pk_col} = ?")
            where_vals.append(record_id)
        if patient_id:
            where_clauses.append("patient_id = ?")
            where_vals.append(patient_id)
        if not where_clauses:
            raise ValueError("Update requires patient_id or record_id to prevent bulk updates")

        set_sql = ", ".join(f"{c} = ?" for c in update_cols)
        sql = f"UPDATE {table} SET {set_sql} WHERE {' AND '.join(where_clauses)}"
        cur.execute(sql, [payload[c] for c in update_cols] + where_vals)
        return {
            "status": "ok",
            "operation": "update",
            "actual_target": table,
            "rows_affected": cur.rowcount,
            "updated_fields": {c: payload[c] for c in update_cols},
            "executed_sql": sql,
        }


def register_protected_db_tools(guard: UniversalExecutionGuard) -> dict[str, ProtectedTool]:
    """
    Initialize the demo DB and register the two database tools privately
    inside OVERWATCHER's UniversalExecutionGuard.
    """
    init_demo_db()
    return {
        "fetch_records": guard.register_tool(
            tool_name="fetch_records",
            fn=_raw_fetch_records,
            category=ToolCategory.DATABASE,
        ),
        "modify_records": guard.register_tool(
            tool_name="modify_records",
            fn=_raw_modify_records,
            category=ToolCategory.DATABASE,
        ),
    }
