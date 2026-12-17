import React from 'react';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  SkipForward,
  Database,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { StageState, StageStatus } from '../types';

interface ArchitectureMapProps {
  stages: Record<string, StageState>;
  finalDecision?: string;
  selectedModule: string | null;
  onSelectModule: (moduleKey: string) => void;
}

const STATUS_STYLES: Record<StageStatus, { border: string; bg: string; badge: string; text: string }> = {
  idle: {
    border: '#242832',
    bg: '#13161b',
    badge: '#1d212a',
    text: '#9ca3af',
  },
  running: {
    border: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.08)',
    badge: 'rgba(56, 189, 248, 0.18)',
    text: '#38bdf8',
  },
  completed: {
    border: '#22c55e',
    bg: 'rgba(34, 197, 94, 0.08)',
    badge: 'rgba(34, 197, 94, 0.18)',
    text: '#22c55e',
  },
  blocked: {
    border: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.10)',
    badge: 'rgba(239, 68, 68, 0.2)',
    text: '#ef4444',
  },
  failed: {
    border: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.10)',
    badge: 'rgba(239, 68, 68, 0.2)',
    text: '#ef4444',
  },
  skipped: {
    border: '#374151',
    bg: '#0f1115',
    badge: '#1f2937',
    text: '#6b7280',
  },
};

function StatusIcon({ status }: { status: StageStatus }) {
  if (status === 'running') return <Loader2 size={13} color="#38bdf8" style={{ animation: 'spin 1s linear infinite' }} />;
  if (status === 'completed') return <CheckCircle2 size={13} color="#22c55e" />;
  if (status === 'blocked' || status === 'failed') return <XCircle size={13} color="#ef4444" />;
  if (status === 'skipped') return <SkipForward size={13} color="#6b7280" />;
  return <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#3b4252', display: 'inline-block' }} />;
}

interface NodeCardProps {
  moduleKey: string;
  stepLabel: string;
  title: string;
  subtitle?: string;
  stage?: StageState;
  selected: boolean;
  onSelect: (k: string) => void;
  children?: React.ReactNode;
}

function NodeCard({
  moduleKey,
  stepLabel,
  title,
  subtitle,
  stage,
  selected,
  onSelect,
  children,
}: NodeCardProps) {
  const status: StageStatus = stage?.status ?? 'idle';
  const palette = STATUS_STYLES[status];

  return (
    <button
      type="button"
      onClick={() => onSelect(moduleKey)}
      className={status === 'running' ? 'stage-running' : ''}
      style={{
        width: '100%',
        textAlign: 'left',
        padding: '9px 10px',
        borderRadius: 8,
        border: `1px solid ${selected ? '#f3f4f6' : palette.border}`,
        borderStyle: status === 'skipped' ? 'dashed' : 'solid',
        background: palette.bg,
        color: '#f3f4f6',
        cursor: 'pointer',
        transition: 'all 0.15s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <span style={{ fontSize: 10, fontWeight: 600, color: palette.text, letterSpacing: '0.03em' }}>
          {stepLabel}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {stage?.duration_ms !== null && stage?.duration_ms !== undefined && (
            <span
              className="mono"
              style={{
                fontSize: 10,
                padding: '1px 5px',
                borderRadius: 4,
                background: palette.badge,
                color: palette.text,
              }}
            >
              {stage.duration_ms.toFixed(1)}ms
            </span>
          )}
          <StatusIcon status={status} />
        </div>
      </div>
      <div style={{ fontSize: 12, fontWeight: 600, marginTop: 3, color: status === 'skipped' ? '#6b7280' : '#f3f4f6' }}>
        {title}
      </div>
      {subtitle && (
        <div style={{ fontSize: 10, color: '#9ca3af', marginTop: 2 }}>{subtitle}</div>
      )}
      {children}
    </button>
  );
}

export const ArchitectureMap: React.FC<ArchitectureMapProps> = ({
  stages,
  finalDecision,
  selectedModule,
  onSelectModule,
}) => {
  const decisionUpper = (finalDecision || '').toUpperCase();
  const isAllow = decisionUpper === 'ALLOW';
  const isBlock = decisionUpper === 'BLOCK';
  const isStepUp = decisionUpper === 'STEP_UP_VERIFICATION';
  const isHuman = decisionUpper === 'HUMAN_APPROVAL';

  return (
    <div
      style={{
        background: '#111317',
        border: '1px solid #1f232b',
        borderRadius: 10,
        padding: 16,
        overflowX: 'auto',
        flexShrink: 0,
        width: '100%',
      }}
    >
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#f3f4f6' }}>
            OVERWATCHER Real-Time Architecture Pipeline
          </div>
          <div style={{ fontSize: 11, color: '#6b7280' }}>
            Live backend SSE stage execution · Click any module to inspect verification output
          </div>
        </div>

        {finalDecision ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 11px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.04em',
              background: isAllow
                ? 'rgba(34,197,94,0.14)'
                : isBlock
                  ? 'rgba(239,68,68,0.14)'
                  : 'rgba(245,158,11,0.14)',
              color: isAllow ? '#22c55e' : isBlock ? '#ef4444' : '#f59e0b',
              border: `1px solid ${isAllow ? '#22c55e55' : isBlock ? '#ef444455' : '#f59e0b55'}`,
            }}
          >
            {isAllow ? <ShieldCheck size={14} /> : <ShieldAlert size={14} />}
            DECISION: {decisionUpper}
          </div>
        ) : (
          <div style={{ fontSize: 11, color: '#6b7280', padding: '4px 10px', borderRadius: 6, border: '1px solid #1f232b' }}>
            Awaiting prompt...
          </div>
        )}
      </div>

      {/* 6-Stage Horizontal Diagram */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '155px 190px 210px 180px 255px 165px',
          gap: 12,
          minWidth: 1180,
          alignItems: 'start',
        }}
      >
        {/* STAGE 1: ENTRY & API LAYER */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7280', letterSpacing: '0.06em', textAlign: 'center' }}>
            STAGE 1: ENTRY & API LAYER
          </div>
          <div
            style={{
              padding: '10px',
              borderRadius: 8,
              border: '1px solid #242832',
              background: '#0d0f12',
              textAlign: 'center',
              fontSize: 11,
              color: '#d1d5db',
            }}
          >
            Clinician / Autonomous AI Agent (Gemini)
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', color: '#4b5563' }}>↓</div>
          <NodeCard
            moduleKey="api_gateway"
            stepLabel="STEP 1"
            title="Request Submission"
            subtitle="API Gateway"
            stage={stages['api_gateway']}
            selected={selectedModule === 'api_gateway'}
            onSelect={onSelectModule}
          />
        </div>

        {/* STAGE 2: PARSING & IDENTITY VERIFICATION */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7280', letterSpacing: '0.06em', textAlign: 'center' }}>
            STAGE 2: PARSING & IDENTITY
          </div>
          <NodeCard
            moduleKey="intent_parser"
            stepLabel="STEP 2"
            title="Intent Parser"
            subtitle="Golden Intent (HMAC-SHA256)"
            stage={stages['intent_parser']}
            selected={selectedModule === 'intent_parser'}
            onSelect={onSelectModule}
          />
          <div style={{ textAlign: 'center', fontSize: 10, color: '#6b7280' }}>
            ↓ Golden Intent (HMAC)
          </div>
          <NodeCard
            moduleKey="identity_verifier"
            stepLabel="STEP 3"
            title="Identity & Device Verifier"
            subtitle="JWT + RBAC + Device Trust"
            stage={stages['identity_verifier']}
            selected={selectedModule === 'identity_verifier'}
            onSelect={onSelectModule}
          />
        </div>

        {/* STAGE 3: DETECTION & ANALYSIS PIPELINE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7280', letterSpacing: '0.06em', textAlign: 'center' }}>
            STAGE 3: DETECTION & ANALYSIS
          </div>
          <NodeCard
            moduleKey="prompt_injection"
            stepLabel="STEP 4"
            title="Prompt Injection Detector"
            stage={stages['prompt_injection']}
            selected={selectedModule === 'prompt_injection'}
            onSelect={onSelectModule}
          />
          <NodeCard
            moduleKey="risk_scoring"
            stepLabel="STEP 5"
            title="Risk Scoring Engine"
            stage={stages['risk_scoring']}
            selected={selectedModule === 'risk_scoring'}
            onSelect={onSelectModule}
          />
          <NodeCard
            moduleKey="consistency_checker"
            stepLabel="STEP 6"
            title="Consistency Checker"
            stage={stages['consistency_checker']}
            selected={selectedModule === 'consistency_checker'}
            onSelect={onSelectModule}
          />
          <NodeCard
            moduleKey="trust_memory"
            stepLabel="STEP 7"
            title="Behavioral Trust Memory"
            stage={stages['trust_memory']}
            selected={selectedModule === 'trust_memory'}
            onSelect={onSelectModule}
          />
          <NodeCard
            moduleKey="behavior_analyzer"
            stepLabel="STEP 8"
            title="Behavior Analyzer"
            stage={stages['behavior_analyzer']}
            selected={selectedModule === 'behavior_analyzer'}
            onSelect={onSelectModule}
          />
        </div>

        {/* STAGE 4: POLICY DECISION GATE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7280', letterSpacing: '0.06em', textAlign: 'center' }}>
            STAGE 4: POLICY GATE
          </div>
          <div style={{ marginTop: 32 }}>
            <NodeCard
              moduleKey="policy_engine"
              stepLabel="STEP 9"
              title="Dynamic Policy Engine"
              subtitle="Rules R1–R9 Outcome"
              stage={stages['policy_engine']}
              selected={selectedModule === 'policy_engine'}
              onSelect={onSelectModule}
            />
          </div>

          {/* Decision Outcome Branches */}
          <div
            style={{
              marginTop: 6,
              padding: 8,
              borderRadius: 8,
              border: '1px solid #1f232b',
              background: '#0d0f12',
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
              fontSize: 10,
            }}
          >
            <div style={{ color: isAllow ? '#22c55e' : '#6b7280', fontWeight: isAllow ? 700 : 500, display: 'flex', justifyContent: 'space-between' }}>
              <span>ALLOW (ExecutionTicket)</span>
              <span>→ UEG</span>
            </div>
            <div style={{ color: isStepUp ? '#f59e0b' : '#6b7280', fontWeight: isStepUp ? 700 : 500, display: 'flex', justifyContent: 'space-between' }}>
              <span>STEP_UP</span>
              <span>→ Audit</span>
            </div>
            <div style={{ color: isHuman ? '#f59e0b' : '#6b7280', fontWeight: isHuman ? 700 : 500, display: 'flex', justifyContent: 'space-between' }}>
              <span>HUMAN_APPROVAL</span>
              <span>→ Audit</span>
            </div>
            <div style={{ color: isBlock ? '#ef4444' : '#6b7280', fontWeight: isBlock ? 700 : 500, display: 'flex', justifyContent: 'space-between' }}>
              <span>BLOCK</span>
              <span>→ Halt</span>
            </div>
          </div>
        </div>

        {/* STAGE 5: UNIVERSAL EXECUTION GUARD & STAGE 6: AUDIT */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7280', letterSpacing: '0.06em', textAlign: 'center' }}>
            STAGE 5: UNIVERSAL EXECUTION GUARD (UEG)
          </div>
          <div
            style={{
              border: '1px dashed #2e3440',
              borderRadius: 10,
              padding: 10,
              background: '#0d0f13',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <NodeCard
              moduleKey="ueg_verifier"
              stepLabel="STEP 10"
              title="Interceptor, Adapters & Verifier"
              stage={stages['ueg_verifier']}
              selected={selectedModule === 'ueg_verifier'}
              onSelect={onSelectModule}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 4, marginTop: 7 }}>
                {['Tool Interceptor', 'Tool Identifier & Adapters', 'Action Verifier'].map((sub) => (
                  <div
                    key={sub}
                    style={{
                      fontSize: 10,
                      padding: '3px 7px',
                      borderRadius: 4,
                      background: '#0b0c0e',
                      border: '1px solid #222630',
                      color: '#9ca3af',
                    }}
                  >
                    {sub}
                  </div>
                ))}
              </div>
            </NodeCard>

            <NodeCard
              moduleKey="execution_monitor"
              stepLabel="STEP 11"
              title="Execution Monitor"
              subtitle="Gateway Evidence & Drift Check"
              stage={stages['execution_monitor']}
              selected={selectedModule === 'execution_monitor'}
              onSelect={onSelectModule}
            />
          </div>

          {/* STAGE 6: AUDIT & TRUST UPDATE */}
          <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7280', letterSpacing: '0.06em', textAlign: 'center' }}>
            STAGE 6: AUDIT & TRUST UPDATE
          </div>
          <div
            style={{
              border: '1px dashed #2e3440',
              borderRadius: 10,
              padding: 10,
              background: '#0d0f13',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <NodeCard
              moduleKey="audit_logger"
              stepLabel="STEP 12"
              title="Audit Logger & Trust Update"
              subtitle="SHA-256 Hash-Chained Log"
              stage={stages['audit_logger']}
              selected={selectedModule === 'audit_logger'}
              onSelect={onSelectModule}
            />
          </div>
        </div>

        {/* TERMINAL TARGET */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7280', letterSpacing: '0.06em', textAlign: 'center' }}>
            TERMINAL TARGET
          </div>
          <div style={{ marginTop: 22 }}>
            <NodeCard
              moduleKey="db_execution"
              stepLabel="DB EXECUTION"
              title="Target Clinical Systems"
              subtitle="(Only executed on ALLOW)"
              stage={stages['db_execution']}
              selected={selectedModule === 'db_execution'}
              onSelect={onSelectModule}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 6, fontSize: 10, color: '#9ca3af' }}>
                {stages['db_execution']?.status === 'skipped' ? <Lock size={12} color="#ef4444" /> : <Database size={12} />}
                <span>SQLite Clinical DB</span>
              </div>
            </NodeCard>
          </div>

          <div
            style={{
              marginTop: 72,
              padding: 10,
              borderRadius: 8,
              border: '1px solid #242832',
              background: '#0d0f12',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 11,
              color: '#9ca3af',
            }}
          >
            <Database size={15} color="#22c55e" />
            <div>
              <div style={{ fontWeight: 600, color: '#e5e7eb' }}>Audit Storage</div>
              <div style={{ fontSize: 10 }}>PostgreSQL / Hash-Chained</div>
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: 16, marginTop: 14, paddingTop: 10, borderTop: '1px solid #1f232b', fontSize: 11, color: '#9ca3af' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#38bdf8' }} /> Running
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e' }} /> Completed / Allowed
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }} /> Blocked / Failed
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#6b7280' }} /> Halted / Skipped
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
          <ArrowRight size={12} /> Verification is strictly separated from DB Execution
        </span>
      </div>
    </div>
  );
};
