export type StageStatus = 'idle' | 'running' | 'completed' | 'blocked' | 'failed' | 'skipped';

export interface StageState {
  module: string;
  step: number;
  status: StageStatus;
  duration_ms: number | null;
  verification_result: Record<string, unknown> | null;
  timestamp: string | null;
  error: string | null;
}

export interface Persona {
  key: string;
  user_id: string;
  role: string;
  device_id: string;
  label: string;
}

export interface TimingsBreakdown {
  total_request_ms?: number;
  agent_processing_ms?: number;
  api_gateway_ms?: number;
  intent_parser_ms?: number;
  identity_verifier_ms?: number;
  prompt_injection_ms?: number;
  risk_scoring_ms?: number;
  consistency_checker_ms?: number;
  trust_memory_ms?: number;
  behavior_analyzer_ms?: number;
  policy_engine_ms?: number;
  audit_logger_ms?: number;
  ueg_verification_ms?: number;
  db_execution_ms?: number;
  execution_monitor_ms?: number;
  total_overwatcher_ms?: number;
  framework_wall_ms?: number;
}

export interface ExecutionRecord {
  request_id: string;
  session_id: string;
  timestamp: string;
  prompt: string;
  persona: Persona;
  proposed_action?: {
    tool_name: string;
    parameters: Record<string, unknown>;
    model: string;
    overwatcher_action: Record<string, unknown>;
  };
  decision?: string;
  guard_decision?: string;
  executed?: boolean;
  auth_response?: Record<string, unknown>;
  guard_result?: Record<string, unknown>;
  db_output?: Record<string, unknown> | null;
  updated_trust_profile?: Record<string, unknown>;
  timings: TimingsBreakdown;
  error?: string;
  error_type?: string;
  agent_response?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  timestamp: string;
  record?: ExecutionRecord;
}

export interface LatencySummary {
  avg_ms: number;
  median_ms: number;
  p95_ms: number;
  min_ms: number;
  max_ms: number;
}

export interface BenchmarkResponse {
  iterations: number;
  use_gemini: boolean;
  without_overwatcher: {
    total: LatencySummary;
    agent: LatencySummary;
    db: LatencySummary;
  };
  with_overwatcher: {
    total: LatencySummary;
    agent: LatencySummary;
    overwatcher_overhead: LatencySummary;
    db: LatencySummary;
  };
}
