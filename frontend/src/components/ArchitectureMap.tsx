import React from 'react';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  SkipForward,
  Database,
  ShieldCheck,
  ShieldAlert,
  Lock,
} from 'lucide-react';
import { StageState, StageStatus } from '../types';

interface ArchitectureMapProps {
  stages: Record<string, StageState>;
  finalDecision?: string;
  selectedModule: string | null;
  onSelectModule: (moduleKey: string) => void;
}

const STATUS_STYLE: Record<StageStatus, { border: string; bg: string; labelColor: string }> = {
  idle: {
    border: 'rgba(226, 232, 240, 0.08)',
    bg: '#13171e',
    labelColor: '#64748b',
  },
  running: {
    border: 'rgba(56, 189, 248, 0.45)',
    bg: '#151c26',
    labelColor: '#38bdf8',
  },
  completed: {
    border: 'rgba(16, 185, 129, 0.4)',
    bg: '#121b1a',
    labelColor: '#10b981',
  },
  blocked: {
    border: 'rgba(225, 29, 72, 0.45)',
    bg: '#1d1419',
    labelColor: '#e11d48',
  },
  failed: {
    border: 'rgba(225, 29, 72, 0.45)',
    bg: '#1d1419',
    labelColor: '#e11d48',
  },
  skipped: {
    border: 'rgba(226, 232, 240, 0.06)',
    bg: '#0f1217',
    labelColor: '#64748b',
  },
};

function StatusIcon({ status }: { status: StageStatus }) {
  if (status === 'running') return <Loader2 size={14} color="#38bdf8" className="icon-spin" />;
  if (status === 'completed') return <CheckCircle2 size={14} color="#10b981" />;
  if (status === 'blocked' || status === 'failed') return <XCircle size={14} color="#e11d48" />;
  if (status === 'skipped') return <SkipForward size={14} color="#64748b" />;
  return <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#334155', display: 'inline-block' }} />;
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
  const palette = STATUS_STYLE[status];

  return (
    <button
      type="button"
      onClick={() => onSelect(moduleKey)}
      style={{
        width: '100%',
        textAlign: 'left',
        padding: '8px 12px',
        borderRadius: 8,
        border: `1px solid ${selected ? '#e5e9f0' : palette.border}`,
        borderStyle: status === 'skipped' ? 'dashed' : 'solid',
        background: palette.bg,
        color: '#e5e9f0',
        cursor: 'pointer',
        transition: 'border-color 150ms cubic-bezier(0.22, 1, 0.36, 1), background-color 150ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 11, fontWeight: 500, color: palette.labelColor }}>
          {stepLabel}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {stage?.duration_ms !== null && stage?.duration_ms !== undefined && (
            <span className="mono" style={{ fontSize: 11, color: palette.labelColor }}>
              {stage.duration_ms.toFixed(1)} ms
            </span>
          )}
          <StatusIcon status={status} />
        </div>
      </div>
      <div style={{ fontSize: 12, fontWeight: 500, marginTop: 4, color: status === 'skipped' ? '#64748b' : '#e5e9f0' }}>
        {title}
      </div>
      {subtitle && (
        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{subtitle}</div>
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

  const decisionColor = isAllow ? '#10b981' : isBlock ? '#e11d48' : '#d97706';

  return (
    <div
      style={{
        background: '#13171e',
        border: '1px solid rgba(226, 232, 240, 0.08)',
        borderRadius: 12,
        padding: 16,
        overflowX: 'auto',
        flexShrink: 0,
        width: '100%',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: '#e5e9f0' }}>
            Verification &amp; execution pipeline
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
            Select any module to inspect its verification payload
          </div>
        </div>

        {finalDecision ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '4px 12px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 500,
              color: decisionColor,
              border: `1px solid ${decisionColor}44`,
              background: '#0f1217',
            }}
          >
            {isAllow ? <ShieldCheck size={14} /> : <ShieldAlert size={14} />}
            <span className="mono">{decisionUpper}</span>
          </div>
        ) : (
          <div style={{ fontSize: 12, color: '#64748b' }}>
            Idle
          </div>
        )}
      </div>

      {/* 6-Stage Horizontal Diagram */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '156px 192px 212px 180px 256px 168px',
          gap: 12,
          minWidth: 1220,
          alignItems: 'start',
        }}
      >
        {/* Stage 1 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 11, fontWeight: 500, color: '#64748b' }}>
            Stage 1 · Entry &amp; API
          </div>
          <div
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              border: '1px solid rgba(226, 232, 240, 0.08)',
              background: '#0f1217',
              fontSize: 12,
              color: '#94a3b8',
            }}
          >
            Clinician / Gemini agent
          </div>
          <NodeCard
            moduleKey="api_gateway"
            stepLabel="Step 1"
            title="Request Submission"
            subtitle="API Gateway"
            stage={stages['api_gateway']}
            selected={selectedModule === 'api_gateway'}
            onSelect={onSelectModule}
          />
        </div>

        {/* Stage 2 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 11, fontWeight: 500, color: '#64748b' }}>
            Stage 2 · Parsing &amp; Identity
          </div>
          <NodeCard
            moduleKey="intent_parser"
            stepLabel="Step 2"
            title="Intent Parser"
            subtitle="Golden Intent (HMAC-SHA256)"
            stage={stages['intent_parser']}
            selected={selectedModule === 'intent_parser'}
            onSelect={onSelectModule}
          />
          <NodeCard
            moduleKey="identity_verifier"
            stepLabel="Step 3"
            title="Identity & Device Verifier"
            subtitle="JWT, RBAC, Device Trust"
            stage={stages['identity_verifier']}
            selected={selectedModule === 'identity_verifier'}
            onSelect={onSelectModule}
          />
        </div>

        {/* Stage 3 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 11, fontWeight: 500, color: '#64748b' }}>
            Stage 3 · Detection &amp; Analysis
          </div>
          <NodeCard
            moduleKey="prompt_injection"
            stepLabel="Step 4"
            title="Prompt Injection Detector"
            stage={stages['prompt_injection']}
            selected={selectedModule === 'prompt_injection'}
            onSelect={onSelectModule}
          />
          <NodeCard
            moduleKey="risk_scoring"
            stepLabel="Step 5"
            title="Risk Scoring Engine"
            stage={stages['risk_scoring']}
            selected={selectedModule === 'risk_scoring'}
            onSelect={onSelectModule}
          />
          <NodeCard
            moduleKey="consistency_checker"
            stepLabel="Step 6"
            title="Consistency Checker"
            stage={stages['consistency_checker']}
            selected={selectedModule === 'consistency_checker'}
            onSelect={onSelectModule}
          />
          <NodeCard
            moduleKey="trust_memory"
            stepLabel="Step 7"
            title="Behavioral Trust Memory"
            stage={stages['trust_memory']}
            selected={selectedModule === 'trust_memory'}
            onSelect={onSelectModule}
          />
          <NodeCard
            moduleKey="behavior_analyzer"
            stepLabel="Step 8"
            title="Behavior Analyzer"
            stage={stages['behavior_analyzer']}
            selected={selectedModule === 'behavior_analyzer'}
            onSelect={onSelectModule}
          />
        </div>

        {/* Stage 4 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 11, fontWeight: 500, color: '#64748b' }}>
            Stage 4 · Policy Gate
          </div>
          <NodeCard
            moduleKey="policy_engine"
            stepLabel="Step 9"
            title="Dynamic Policy Engine"
            subtitle="Rules R1–R9"
            stage={stages['policy_engine']}
            selected={selectedModule === 'policy_engine'}
            onSelect={onSelectModule}
          />

          <div
            style={{
              padding: 12,
              borderRadius: 8,
              border: '1px solid rgba(226, 232, 240, 0.08)',
              background: '#0f1217',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              fontSize: 11,
            }}
          >
            <div style={{ color: isAllow ? '#10b981' : '#64748b', fontWeight: isAllow ? 500 : 400, display: 'flex', justifyContent: 'space-between' }}>
              <span className="mono">ALLOW</span>
              <span>UEG</span>
            </div>
            <div style={{ color: isStepUp ? '#d97706' : '#64748b', fontWeight: isStepUp ? 500 : 400, display: 'flex', justifyContent: 'space-between' }}>
              <span className="mono">STEP_UP</span>
              <span>Audit</span>
            </div>
            <div style={{ color: isHuman ? '#d97706' : '#64748b', fontWeight: isHuman ? 500 : 400, display: 'flex', justifyContent: 'space-between' }}>
              <span className="mono">HUMAN_APPROVAL</span>
              <span>Audit</span>
            </div>
            <div style={{ color: isBlock ? '#e11d48' : '#64748b', fontWeight: isBlock ? 500 : 400, display: 'flex', justifyContent: 'space-between' }}>
              <span className="mono">BLOCK</span>
              <span>Halt</span>
            </div>
          </div>
        </div>

        {/* Stage 5 & Stage 6 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 500, color: '#64748b' }}>
              Stage 5 · Universal Execution Guard
            </div>
            <div
              style={{
                border: '1px dashed rgba(226, 232, 240, 0.14)',
                borderRadius: 8,
                padding: 8,
                background: '#0f1217',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <NodeCard
                moduleKey="ueg_verifier"
                stepLabel="Step 10"
                title="Interceptor, Adapters & Verifier"
                stage={stages['ueg_verifier']}
                selected={selectedModule === 'ueg_verifier'}
                onSelect={onSelectModule}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                  {['Tool Interceptor', 'Tool Identifier & Adapters', 'Action Verifier'].map((sub) => (
                    <div
                      key={sub}
                      style={{
                        fontSize: 11,
                        padding: '4px 8px',
                        borderRadius: 4,
                        background: '#0c0e12',
                        border: '1px solid rgba(226, 232, 240, 0.06)',
                        color: '#94a3b8',
                      }}
                    >
                      {sub}
                    </div>
                  ))}
                </div>
              </NodeCard>

              <NodeCard
                moduleKey="execution_monitor"
                stepLabel="Step 11"
                title="Execution Monitor"
                subtitle="Evidence & drift check"
                stage={stages['execution_monitor']}
                selected={selectedModule === 'execution_monitor'}
                onSelect={onSelectModule}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 500, color: '#64748b' }}>
              Stage 6 · Audit &amp; Trust Update
            </div>
            <NodeCard
              moduleKey="audit_logger"
              stepLabel="Step 12"
              title="Audit Logger & Trust Update"
              subtitle="SHA-256 hash chain"
              stage={stages['audit_logger']}
              selected={selectedModule === 'audit_logger'}
              onSelect={onSelectModule}
            />
          </div>
        </div>

        {/* Terminal Target */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 500, color: '#64748b' }}>
              Terminal Target
            </div>
            <NodeCard
              moduleKey="db_execution"
              stepLabel="Database"
              title="Target Clinical Systems"
              subtitle="Executed only on ALLOW"
              stage={stages['db_execution']}
              selected={selectedModule === 'db_execution'}
              onSelect={onSelectModule}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 11, color: '#94a3b8' }}>
                {stages['db_execution']?.status === 'skipped' ? (
                  <Lock size={14} color="#e11d48" />
                ) : (
                  <Database size={14} color="#94a3b8" />
                )}
                <span>SQLite Clinical DB</span>
              </div>
            </NodeCard>
          </div>

          <div
            style={{
              padding: 12,
              borderRadius: 8,
              border: '1px solid rgba(226, 232, 240, 0.08)',
              background: '#0f1217',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 11,
              color: '#94a3b8',
            }}
          >
            <Database size={14} color="#10b981" />
            <div>
              <div style={{ fontWeight: 500, color: '#e5e9f0' }}>Audit Storage</div>
              <div>Hash-chained DB</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
