import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { ExecutionRecord, StageState } from '../types';

interface ExecutionInspectorProps {
  record: ExecutionRecord | null;
  stages: Record<string, StageState>;
  selectedModule: string | null;
}

interface AccordionBoxProps {
  title: string;
  data: unknown;
  defaultOpen?: boolean;
}

function AccordionBox({ title, data, defaultOpen = false }: AccordionBoxProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className="interactive-bounce"
      style={{
        background: 'var(--bg-subcard)',
        border: '1px solid var(--border-main)',
        borderRadius: 10,
        overflow: 'hidden',
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '11px 14px',
          background: 'transparent',
          border: 'none',
          color: 'var(--text-primary)',
          fontSize: 12,
          fontWeight: 500,
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <span>
          {title}{' '}
          <span className="mono" style={{ color: 'var(--text-muted)', marginLeft: 4 }}>
            {'{ }'}
          </span>
        </span>
        {open ? (
          <ChevronDown size={14} color="var(--text-muted)" />
        ) : (
          <ChevronRight size={14} color="var(--text-muted)" />
        )}
      </button>

      {open && (
        <div
          style={{
            padding: '0 14px 12px 14px',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <pre
            className="mono"
            style={{
              margin: '10px 0 0 0',
              fontSize: 11,
              color: 'var(--text-secondary)',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              maxHeight: 160,
              overflowY: 'auto',
            }}
          >
            {data === undefined || data === null ? '—' : JSON.stringify(data, null, 2)}
          </pre>
        </div>
      )}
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
        background: 'var(--bg-card)',
        border: '1px solid var(--border-main)',
        borderRadius: 14,
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
          Execution &amp; Verification Inspector
        </div>
        {selectedModule && activeStage ? (
          <span
            className="mono"
            style={{
              fontSize: 11,
              padding: '2px 8px',
              borderRadius: 6,
              background: 'var(--bg-subcard)',
              border: '1px solid var(--border-strong)',
              color: activeStage.status === 'completed' ? 'var(--accent-allow)' : activeStage.status === 'blocked' ? 'var(--accent-block)' : 'var(--text-muted)',
            }}
          >
            {selectedModule} · {activeStage.status}
          </span>
        ) : record ? (
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {record.request_id}
          </span>
        ) : null}
      </div>

      {activeStage && (
        <AccordionBox
          title={`Stage event: ${selectedModule}`}
          data={activeStage}
          defaultOpen
        />
      )}

      <AccordionBox
        title="Prompt & proposed action"
        data={
          record
            ? {
                prompt: record.prompt,
                persona: record.persona,
                proposed_action: record.proposed_action,
              }
            : null
        }
      />
      <AccordionBox
        title="Verification & policy"
        data={
          record
            ? {
                decision: record.decision,
                policy_result: auth?.policy_result,
                parsed_intent: auth?.parsed_intent,
                prompt_injection: auth?.prompt_injection_result,
                consistency: auth?.consistency_result,
                risk_score: auth?.risk_score,
                anomaly_result: auth?.anomaly_result,
              }
            : null
        }
      />
      <AccordionBox
        title="UEG, monitor & audit"
        data={
          record
            ? {
                guard_decision: record.guard_decision,
                executed: record.executed,
                ueg_reasons: guard?.reasons,
                execution_monitor: guard?.execution_record,
                audit_entry_id: auth?.audit_entry_id,
                updated_trust_profile: record.updated_trust_profile,
                db_output: record.db_output,
              }
            : null
        }
      />
    </div>
  );
};
