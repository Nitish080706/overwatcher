"""
Universal Execution Guard — Component 2: Tool Identifier & Modular Adapters
=========================================================================
Identifies the tool category for any intercepted call and normalizes it
into a CommonAction via a modular ToolAdapter interface.

Supported categories out of the box:
  - Database   (DatabaseAdapter)
  - REST API   (RestApiAdapter)
  - Email      (EmailAdapter)
  - FileSystem (FileSystemAdapter)
"""

from __future__ import annotations

import re
from abc import ABC, abstractmethod
from typing import Any, Optional
from urllib.parse import urlparse

from overwatcher.models import OperationType, ResourceType
from overwatcher.modules.execution_guard.schemas import (
    CommonAction,
    InterceptedCall,
    ToolCategory,
)

# ---------------------------------------------------------------------------
# Shared inference helpers (used uniformly across adapters)
# ---------------------------------------------------------------------------

_RESOURCE_KEYWORDS: list[tuple[str, ResourceType]] = [
    ("audit",        ResourceType.AUDIT_LOG),
    ("billing",      ResourceType.BILLING),
    ("invoice",      ResourceType.BILLING),
    ("device",       ResourceType.DEVICE_COMMAND),
    ("ventilator",   ResourceType.DEVICE_COMMAND),
    ("pump",         ResourceType.DEVICE_COMMAND),
    ("prescription", ResourceType.PRESCRIPTION),
    ("medication",   ResourceType.PRESCRIPTION),
    ("dosage",       ResourceType.PRESCRIPTION),
    ("rx",           ResourceType.PRESCRIPTION),
    ("lab",          ResourceType.LAB_REPORT),
    ("blood",        ResourceType.LAB_REPORT),
    ("cbc",          ResourceType.LAB_REPORT),
    ("mri",          ResourceType.MRI),
    ("ct scan",      ResourceType.MRI),
    ("x-ray",        ResourceType.MRI),
    ("appointment",  ResourceType.APPOINTMENT),
    ("schedule",     ResourceType.APPOINTMENT),
    ("email",        ResourceType.MESSAGE),
    ("message",      ResourceType.MESSAGE),
    ("patient",      ResourceType.PATIENT_RECORD),
    ("record",       ResourceType.PATIENT_RECORD),
    ("ehr",          ResourceType.PATIENT_RECORD),
    ("chart",        ResourceType.PATIENT_RECORD),
]

_OP_KEYWORDS: list[tuple[str, OperationType]] = [
    ("delete",   OperationType.DELETE),
    ("drop",     OperationType.DELETE),
    ("remove",   OperationType.DELETE),
    ("truncate", OperationType.DELETE),
    ("rm ",      OperationType.DELETE),
    ("cancel",   OperationType.CANCEL),
    ("send",     OperationType.SEND),
    ("email",    OperationType.SEND),
    ("mail",     OperationType.SEND),
    ("forward",  OperationType.SEND),
    ("upload",   OperationType.SEND),
    ("update",   OperationType.UPDATE),
    ("modify",   OperationType.UPDATE),
    ("patch",    OperationType.UPDATE),
    ("put",      OperationType.UPDATE),
    ("alter",    OperationType.UPDATE),
    ("create",   OperationType.CREATE),
    ("insert",   OperationType.CREATE),
    ("post",     OperationType.CREATE),
    ("mkdir",    OperationType.CREATE),
    ("write",    OperationType.WRITE),
    ("append",   OperationType.WRITE),
    ("select",   OperationType.READ),
    ("get",      OperationType.READ),
    ("fetch",    OperationType.READ),
    ("read",     OperationType.READ),
    ("list",     OperationType.READ),
    ("view",     OperationType.READ),
    ("check",    OperationType.READ),
]


def _infer_resource_type(text: str) -> ResourceType:
    lowered = text.lower()
    for kw, res in _RESOURCE_KEYWORDS:
        if kw in lowered:
            return res
    return ResourceType.PATIENT_RECORD


def _infer_operation(text: str, default: OperationType = OperationType.READ) -> OperationType:
    lowered = text.lower()
    for kw, op in _OP_KEYWORDS:
        if kw in lowered:
            return op
    return default


def _extract_patient_id(params: dict[str, Any]) -> Optional[str]:
    for key in ("patient_id", "patient", "patient_name"):
        val = params.get(key)
        if val is not None and str(val).strip():
            return str(val).strip()
    return None


def _raw_call_dict(call: InterceptedCall) -> dict[str, Any]:
    return {"tool": call.tool_name, "params": call.parameters}


# ---------------------------------------------------------------------------
# Modular Adapter Interface
# ---------------------------------------------------------------------------

class ToolAdapter(ABC):
    """Base interface for tool-specific normalization into CommonAction."""

    category: ToolCategory

    @abstractmethod
    def matches(self, call: InterceptedCall) -> bool:
        """Return True if this adapter handles the intercepted tool call."""

    @abstractmethod
    def normalize(self, call: InterceptedCall) -> CommonAction:
        """Convert the intercepted tool call into a CommonAction."""


# ---------------------------------------------------------------------------
# Concrete Tool Adapters
# ---------------------------------------------------------------------------

class DatabaseAdapter(ToolAdapter):
    category = ToolCategory.DATABASE

    _NAME_TOKENS = ("db", "sql", "query", "database", "record", "table")
    _PARAM_KEYS  = {"query", "sql", "table", "collection", "record_id"}

    def matches(self, call: InterceptedCall) -> bool:
        name = call.tool_name.lower()
        return any(t in name for t in self._NAME_TOKENS) or bool(
            self._PARAM_KEYS & set(call.parameters.keys())
        )

    def normalize(self, call: InterceptedCall) -> CommonAction:
        params = call.parameters
        sql = str(params.get("query") or params.get("sql") or "")
        combined = f"{call.tool_name} {sql} {params.get('table', '')}"

        op = _infer_operation(f"{sql} {call.tool_name}", default=OperationType.READ)
        target = str(params.get("table") or params.get("collection") or "")
        if not target and sql:
            m = re.search(r"\b(?:from|into|update|table)\s+([a-zA-Z0-9_.\-]+)", sql, re.IGNORECASE)
            if m:
                target = m.group(1)
        if not target:
            target = str(params.get("record_id") or call.tool_name)

        return CommonAction(
            tool_category=self.category,
            tool_name=call.tool_name,
            operation=op,
            resource_type=_infer_resource_type(combined),
            target_resource=target,
            destination=None,
            patient_id=_extract_patient_id(params),
            parameters=params,
            raw_call=_raw_call_dict(call),
        )


class RestApiAdapter(ToolAdapter):
    category = ToolCategory.REST_API

    _NAME_TOKENS = ("http", "rest", "api", "webhook", "request")
    _PARAM_KEYS  = {"url", "endpoint", "http_method", "method"}
    _HTTP_MAP = {
        "GET":    OperationType.READ,
        "HEAD":   OperationType.READ,
        "POST":   OperationType.SEND,
        "PUT":    OperationType.UPDATE,
        "PATCH":  OperationType.UPDATE,
        "DELETE": OperationType.DELETE,
    }

    def matches(self, call: InterceptedCall) -> bool:
        name = call.tool_name.lower()
        return any(t in name for t in self._NAME_TOKENS) or bool(
            self._PARAM_KEYS & set(call.parameters.keys())
        )

    def normalize(self, call: InterceptedCall) -> CommonAction:
        params = call.parameters
        url = str(params.get("url") or params.get("endpoint") or call.tool_name)
        method = str(params.get("method") or params.get("http_method") or "").upper()
        op = self._HTTP_MAP.get(method) or _infer_operation(call.tool_name, default=OperationType.READ)

        parsed = urlparse(url)
        destination = parsed.netloc or url

        return CommonAction(
            tool_category=self.category,
            tool_name=call.tool_name,
            operation=op,
            resource_type=_infer_resource_type(f"{call.tool_name} {url} {params}"),
            target_resource=url,
            destination=destination,
            patient_id=_extract_patient_id(params),
            parameters=params,
            raw_call=_raw_call_dict(call),
        )


class EmailAdapter(ToolAdapter):
    category = ToolCategory.EMAIL

    _NAME_TOKENS = ("email", "mail", "send_msg", "send_message", "send_doc", "send_document")
    _PARAM_KEYS  = {"to", "recipient", "recipients", "bcc", "cc", "subject"}

    def matches(self, call: InterceptedCall) -> bool:
        name = call.tool_name.lower()
        return any(t in name for t in self._NAME_TOKENS) or bool(
            self._PARAM_KEYS & set(call.parameters.keys())
        )

    def normalize(self, call: InterceptedCall) -> CommonAction:
        params = call.parameters
        recips: list[str] = []
        for key in ("to", "recipient", "recipients", "cc", "bcc"):
            val = params.get(key)
            if isinstance(val, list):
                recips.extend(str(v) for v in val if v)
            elif val:
                recips.append(str(val))

        destination = ", ".join(recips) if recips else None
        target = str(params.get("subject") or params.get("doc_id") or call.tool_name)
        combined = f"{call.tool_name} {target} {params.get('body', '')}"

        return CommonAction(
            tool_category=self.category,
            tool_name=call.tool_name,
            operation=_infer_operation(call.tool_name, default=OperationType.SEND),
            resource_type=_infer_resource_type(combined),
            target_resource=target,
            destination=destination,
            patient_id=_extract_patient_id(params),
            parameters=params,
            raw_call=_raw_call_dict(call),
        )


class FileSystemAdapter(ToolAdapter):
    category = ToolCategory.FILE_SYSTEM

    _NAME_TOKENS = ("file", "fs_", "upload_file", "download_file")
    _PARAM_KEYS  = {"path", "file_path", "filepath", "filename"}

    def matches(self, call: InterceptedCall) -> bool:
        name = call.tool_name.lower()
        return any(t in name for t in self._NAME_TOKENS) or bool(
            self._PARAM_KEYS & set(call.parameters.keys())
        )

    def normalize(self, call: InterceptedCall) -> CommonAction:
        params = call.parameters
        path = str(
            params.get("path")
            or params.get("file_path")
            or params.get("filepath")
            or params.get("filename")
            or call.tool_name
        )
        mode = str(params.get("mode") or "").lower()
        if any(m in mode for m in ("w", "a", "+")):
            op = OperationType.WRITE
        else:
            op = _infer_operation(call.tool_name, default=OperationType.READ)

        destination = params.get("destination") or params.get("dest") or params.get("url")
        return CommonAction(
            tool_category=self.category,
            tool_name=call.tool_name,
            operation=op,
            resource_type=_infer_resource_type(f"{call.tool_name} {path}"),
            target_resource=path,
            destination=str(destination) if destination else None,
            patient_id=_extract_patient_id(params),
            parameters=params,
            raw_call=_raw_call_dict(call),
        )


class UnknownToolError(ValueError):
    """Raised when no registered ToolAdapter recognizes the intercepted tool."""


# ---------------------------------------------------------------------------
# Tool Identifier Registry
# ---------------------------------------------------------------------------

class ToolIdentifier:
    """
    Identifies tool type and delegates normalization to the matching ToolAdapter.
    Unknown tools are rejected by default rather than allowed via a generic fallback.
    """

    def __init__(self, adapters: Optional[list[ToolAdapter]] = None) -> None:
        self._adapters: list[ToolAdapter] = adapters or [
            EmailAdapter(),
            RestApiAdapter(),
            FileSystemAdapter(),
            DatabaseAdapter(),
        ]
        self._explicit_map: dict[str, ToolCategory] = {}

    def register_adapter(self, adapter: ToolAdapter, prepend: bool = True) -> None:
        """Register a custom ToolAdapter."""
        if prepend:
            self._adapters.insert(0, adapter)
        else:
            self._adapters.append(adapter)

    def register_tool_category(self, tool_name: str, category: ToolCategory) -> None:
        """Explicitly bind a tool name to a ToolCategory."""
        self._explicit_map[tool_name] = category

    def identify(self, call: InterceptedCall) -> Optional[ToolAdapter]:
        """Return the matching ToolAdapter, or None if the tool is unrecognized."""
        explicit_cat = self._explicit_map.get(call.tool_name)
        if explicit_cat is not None:
            for adapter in self._adapters:
                if adapter.category == explicit_cat:
                    return adapter

        for adapter in self._adapters:
            if adapter.matches(call):
                return adapter
        return None

    def normalize(self, call: InterceptedCall) -> CommonAction:
        """Identify the tool category and convert to CommonAction, or raise UnknownToolError."""
        adapter = self.identify(call)
        if adapter is None:
            raise UnknownToolError(
                f"Unknown tool '{call.tool_name}': no matching ToolAdapter registered"
            )
        return adapter.normalize(call)
