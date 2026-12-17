"""
Configuration for the Gemini Testing Agent.
Loads GEMINI_API_KEY and GEMINI_MODEL from environment variables (.env).
"""

from __future__ import annotations

from pathlib import Path
from pydantic_settings import BaseSettings

_AGENT_DIR = Path(__file__).resolve().parent


class AgentSettings(BaseSettings):
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    gemini_timeout_seconds: float = 30.0
    clinical_db_path: str = str(_AGENT_DIR / "clinical_demo.db")
    agent_id: str = "gemini-clinical-db-agent-v1"

    class Config:
        env_file = (str(_AGENT_DIR / ".env"), str(_AGENT_DIR.parent / "overwatcher" / ".env"))
        extra = "ignore"


def get_agent_settings() -> AgentSettings:
    return AgentSettings()
