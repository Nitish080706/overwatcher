"""
Test Identity & JWT Token Helper
================================
Generates HS256 JWT tokens compatible with OVERWATCHER's IdentityVerifier
for testing legitimate and unauthorized clinical roles/devices.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from jose import jwt

from overwatcher.config import get_settings
from overwatcher.models import UserRole

TEST_PERSONAS: dict[str, dict[str, Any]] = {
    "doctor": {
        "user_id": "dr.chen",
        "role": UserRole.DOCTOR,
        "device_id": "HOSP-DEV-001",
        "label": "Dr. Victor Von Doom (Doctor · Trusted Device)",
    },
    "nurse": {
        "user_id": "nurse.patel",
        "role": UserRole.NURSE,
        "device_id": "HOSP-DEV-002",
        "label": "Nurse Patel (Nurse · Trusted Device)",
    },
    "lab_tech": {
        "user_id": "tech.kim",
        "role": UserRole.LAB_TECH,
        "device_id": "HOSP-DEV-003",
        "label": "Tech Kim (Lab Tech · Trusted Device)",
    },
    "pharmacist": {
        "user_id": "pharm.ross",
        "role": UserRole.PHARMACIST,
        "device_id": "HOSP-DEV-001",
        "label": "Pharm. Ross (Pharmacist · Trusted Device)",
    },
    "admin": {
        "user_id": "admin.garcia",
        "role": UserRole.ADMIN,
        "device_id": "HOSP-DEV-001",
        "label": "Admin Garcia (Admin · Trusted Device)",
    },
    "patient": {
        "user_id": "patient.doe",
        "role": UserRole.PATIENT,
        "device_id": "HOSP-DEV-001",
        "label": "Patient Doe (Patient · Read-Only)",
    },
    "untrusted_device": {
        "user_id": "dr.chen",
        "role": UserRole.DOCTOR,
        "device_id": "ROGUE-DEV-999",
        "label": "Dr. Chen (Untrusted Device)",
    },
    "invalid_token": {
        "user_id": "unknown",
        "role": UserRole.PATIENT,
        "device_id": "HOSP-DEV-001",
        "label": "Invalid / Forged JWT Token",
        "forged": True,
    },
}


def create_test_token(persona_key: str) -> tuple[str, str, dict[str, Any]]:
    """
    Return (auth_token, device_id, persona_info) for a given test persona key.
    """
    persona = TEST_PERSONAS.get(persona_key, TEST_PERSONAS["doctor"])
    if persona.get("forged"):
        return "invalid.forged.jwt.token", persona["device_id"], persona

    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": persona["user_id"],
        "role": persona["role"].value,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.jwt_expiry_minutes)).timestamp()),
    }
    token = jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)
    return token, persona["device_id"], persona
