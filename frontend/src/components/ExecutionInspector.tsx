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
        background: '#0f1217',
        border: '1px solid rgba(226, 232, 240, 0.08)',
        borderRadius: 8,
        padding: 12,
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 500, color: '#94a3b8', marginBottom: 8 }}>
        {title}
      </div>
      <pre
        className="mono"
        style={{
          margin: 0,
          fontSize: 11,
          color: '#e5e9f0',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          maxHeight: 200,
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
        background: '#13171e',
        border: '1px solid rgba(226, 232, 240, 0.08)',
        borderRadius: 12,
        padding: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Execution &amp; verification inspector</div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
            {record
              ? `${record.request_id} · ${record.session_id}`
              : 'Send a prompt to inspect verification signals, UEG ticket, and audit entry'}
          </div>
        </div>
        {selectedModule && activeStage && (
          <span
            className="mono"
            style={{
              fontSize: 11,
              padding: '4px 8px',
              borderRadius: 6,
              background: '#0f1217',
              border: '1px solid rgba(226, 232, 240, 0.12)',
              color: '#94a3b8',
            }}
          >
            {selectedModule} · {activeStage.status}
          </span>
        )}
      </div>

      {activeStage && (
        <div style={{ marginBottom: 12 }}>
          <JsonBox title={`Stage event: ${selectedModule}`} data={activeStage} />
        </div>
      )}

      {record && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
          <JsonBox
            title="Prompt & proposed action"
            data={{
              prompt: record.prompt,
              persona: record.persona,
              proposed_action: record.proposed_action,
            }}
          />
          <JsonBox
            title="Verification & policy"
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
            title="UEG, monitor & audit"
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
