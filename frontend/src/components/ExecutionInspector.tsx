import React from 'react';
import { ExecutionRecord, StageState } from '../types';

interface ExecutionInspectorProps {
  record: ExecutionRecord | null;
  stages: Record<string, StageState>;
  selectedModule: string | null;
}

function JsonBox({ title, data }: { title: string; data: unknown }) {
  return (
    <div
      style={{
        background: '#0d0f13',
        border: '1px solid #1f232b',
        borderRadius: 8,
        padding: 12,
      }}
    >
      <div style={{ fontSize: 11, fontWeight: 600, color: '#9ca3af', marginBottom: 6 }}>
        {title}
      </div>
      <pre
        className="mono"
        style={{
          margin: 0,
          fontSize: 11,
          color: '#e5e7eb',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          maxHeight: 210,
          overflowY: 'auto',
        }}
      >
        {data === undefined || data === null ? '—' : JSON.stringify(data, null, 2)}
      </pre>
    </div>
  );
}

export const ExecutionInspector: React.FC<ExecutionInspectorProps> = ({
  record,
  stages,
  selectedModule,
}) => {
  const activeStage = selectedModule ? stages[selectedModule] : null;
  const auth = record?.auth_response as Record<string, unknown> | undefined;
  const guard = record?.guard_result as Record<string, unknown> | undefined;

  return (
    <div
      style={{
        background: '#111317',
        border: '1px solid #1f232b',
        borderRadius: 10,
        padding: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>Execution & Verification Inspector</div>
          <div style={{ fontSize: 11, color: '#6b7280' }}>
            {record
              ? `Request ${record.request_id} · Session ${record.session_id}`
              : 'Run a prompt to inspect OVERWATCHER verification, UEG, Execution Monitor & Audit Log'}
          </div>
        </div>
        {selectedModule && activeStage && (
          <span
            className="mono"
            style={{
              fontSize: 11,
              padding: '3px 8px',
              borderRadius: 6,
              background: '#1a1d24',
              border: '1px solid #2c313c',
              color: '#38bdf8',
            }}
          >
            Selected: {selectedModule} ({activeStage.status})
          </span>
        )}
      </div>

      {activeStage && (
        <div style={{ marginBottom: 12 }}>
          <JsonBox
            title={`Selected Stage Event (${selectedModule})`}
            data={activeStage}
          />
        </div>
      )}

      {record && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
          <JsonBox
            title="1. Original Prompt & Proposed Action"
            data={{
              prompt: record.prompt,
              persona: record.persona,
              proposed_action: record.proposed_action,
            }}
          />
          <JsonBox
            title="2. OVERWATCHER Verification & Policy"
            data={{
              decision: record.decision,
              policy_result: auth?.policy_result,
              parsed_intent: auth?.parsed_intent,
              prompt_injection: auth?.prompt_injection_result,
              consistency: auth?.consistency_result,
              risk_score: auth?.risk_score,
              anomaly_result: auth?.anomaly_result,
            }}
          />
          <JsonBox
            title="3. UEG, Execution Monitor & Audit Log"
            data={{
              guard_decision: record.guard_decision,
              executed: record.executed,
              ueg_reasons: guard?.reasons,
              execution_monitor: guard?.execution_record,
              audit_entry_id: auth?.audit_entry_id,
              updated_trust_profile: record.updated_trust_profile,
              db_output: record.db_output,
            }}
          />
        </div>
      )}
    </div>
  );
};
