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
        background: '#171718',
        border: '1px solid rgba(87, 10, 10, 0.5)',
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
          color: '#ffffff',
          fontSize: 12,
          fontWeight: 500,
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <span>
          {title}{' '}
          <span className="mono" style={{ color: '#9A9AA0', marginLeft: 4 }}>
            {'{ }'}
          </span>
        </span>
        {open ? (
          <ChevronDown size={14} color="#9A9AA0" />
        ) : (
          <ChevronRight size={14} color="#9A9AA0" />
        )}
      </button>

      {open && (
        <div
          style={{
            padding: '0 14px 12px 14px',
            borderTop: '1px solid rgba(87, 10, 10, 0.35)',
          }}
        >
          <pre
            className="mono"
            style={{
              margin: '10px 0 0 0',
              fontSize: 11,
              color: '#d4d4d8',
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
        background: '#000000',
        border: '1px solid rgba(87, 10, 10, 0.55)',
        borderRadius: 14,
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#ffffff' }}>
          Execution &amp; Verification Inspector
        </div>
        {selectedModule && activeStage ? (
          <span
            className="mono"
            style={{
              fontSize: 11,
              padding: '2px 8px',
              borderRadius: 6,
              background: '#171718',
              border: '1px solid rgba(87, 10, 10, 0.65)',
              color: activeStage.status === 'completed' ? '#15FF00' : activeStage.status === 'blocked' ? '#FF0000' : '#9A9AA0',
            }}
          >
            {selectedModule} · {activeStage.status}
          </span>
        ) : record ? (
          <span className="mono" style={{ fontSize: 11, color: '#9A9AA0' }}>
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
