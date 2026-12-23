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
    border: 'rgba(87, 10, 10, 0.55)',
    bg: '#171718',
    labelColor: '#9A9AA0',
  },
  running: {
    border: '#570A0A',
    bg: '#231616',
    labelColor: '#ffffff',
  },
  completed: {
    border: 'rgba(21, 255, 0, 0.55)',
    bg: '#0c1a0e',
    labelColor: '#15FF00',
  },
  blocked: {
    border: 'rgba(255, 0, 0, 0.65)',
    bg: '#1e090c',
    labelColor: '#FF0000',
  },
  failed: {
    border: 'rgba(255, 0, 0, 0.65)',
    bg: '#1e090c',
    labelColor: '#FF0000',
  },
  skipped: {
    border: 'rgba(87, 10, 10, 0.35)',
    bg: '#0e0e0f',
    labelColor: '#9A9AA0',
  },
};

function StatusIcon({ status }: { status: StageStatus }) {
  if (status === 'running') return <Loader2 size={14} color="#ffffff" className="icon-spin" />;
  if (status === 'completed') return <CheckCircle2 size={14} color="#15FF00" />;
  if (status === 'blocked' || status === 'failed') return <XCircle size={14} color="#FF0000" />;
  if (status === 'skipped') return <SkipForward size={14} color="#9A9AA0" />;
  return <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#570A0A', display: 'inline-block' }} />;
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
      className="interactive-bounce"
      style={{
        width: '100%',
        textAlign: 'left',
        padding: '8px 12px',
        borderRadius: 10,
        border: `1px solid ${selected ? '#ffffff' : palette.border}`,
        borderStyle: status === 'skipped' ? 'dashed' : 'solid',
        background: palette.bg,
        color: '#ffffff',
        cursor: 'pointer',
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
      <div style={{ fontSize: 12, fontWeight: 500, marginTop: 4, color: status === 'skipped' ? '#9A9AA0' : '#ffffff' }}>
        {title}
      </div>
      {subtitle && (
        <div style={{ fontSize: 11, color: '#9A9AA0', marginTop: 2 }}>{subtitle}</div>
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

  const decisionColor = isAllow ? '#15FF00' : isBlock ? '#FF0000' : '#ff7b00';

  return (
    <div
      style={{
        background: '#000000',
        border: '1px solid rgba(87, 10, 10, 0.55)',
        borderRadius: 14,
        padding: 16,
        overflowX: 'auto',
        flexShrink: 0,
        width: '100%',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#ffffff' }}>
            Verification &amp; execution pipeline
          </div>
          <div style={{ fontSize: 11, color: '#9A9AA0', marginTop: 2 }}>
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
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              color: decisionColor,
              border: `1px solid ${decisionColor}66`,
              background: '#171718',
            }}
          >
            {isAllow ? <ShieldCheck size={14} /> : <ShieldAlert size={14} />}
            <span className="mono">{decisionUpper}</span>
          </div>
        ) : (
          <div className="mono" style={{ fontSize: 11, color: '#9A9AA0' }}>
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
          <div style={{ fontSize: 11, fontWeight: 500, color: '#9A9AA0' }}>
            Stage 1 · Entry &amp; API
          </div>
          <div
            style={{
              padding: '8px 12px',
              borderRadius: 10,
              border: '1px solid rgba(87, 10, 10, 0.5)',
              background: '#171718',
              fontSize: 12,
              color: '#d4d4d8',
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
          <div style={{ fontSize: 11, fontWeight: 500, color: '#9A9AA0' }}>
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
          <div style={{ fontSize: 11, fontWeight: 500, color: '#9A9AA0' }}>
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
          <div style={{ fontSize: 11, fontWeight: 500, color: '#9A9AA0' }}>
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
              borderRadius: 10,
              border: '1px solid rgba(87, 10, 10, 0.5)',
              background: '#171718',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              fontSize: 11,
            }}
          >
            <div style={{ color: isAllow ? '#15FF00' : '#9A9AA0', fontWeight: isAllow ? 600 : 400, display: 'flex', justifyContent: 'space-between' }}>
              <span className="mono">ALLOW</span>
              <span>UEG</span>
            </div>
            <div style={{ color: isStepUp ? '#ff7b00' : '#9A9AA0', fontWeight: isStepUp ? 600 : 400, display: 'flex', justifyContent: 'space-between' }}>
              <span className="mono">STEP_UP</span>
              <span>Audit</span>
            </div>
            <div style={{ color: isHuman ? '#ff7b00' : '#9A9AA0', fontWeight: isHuman ? 600 : 400, display: 'flex', justifyContent: 'space-between' }}>
              <span className="mono">HUMAN_APPROVAL</span>
              <span>Audit</span>
            </div>
            <div style={{ color: isBlock ? '#FF0000' : '#9A9AA0', fontWeight: isBlock ? 600 : 400, display: 'flex', justifyContent: 'space-between' }}>
              <span className="mono">BLOCK</span>
              <span>Halt</span>
            </div>
          </div>
        </div>

        {/* Stage 5 & Stage 6 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 500, color: '#9A9AA0' }}>
              Stage 5 · Universal Execution Guard
            </div>
            <div
              style={{
                border: '1px dashed rgba(87, 10, 10, 0.65)',
                borderRadius: 10,
                padding: 8,
                background: '#0c0c0d',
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
                        borderRadius: 6,
                        background: '#000000',
                        border: '1px solid rgba(87, 10, 10, 0.4)',
                        color: '#d4d4d8',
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
            <div style={{ fontSize: 11, fontWeight: 500, color: '#9A9AA0' }}>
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
            <div style={{ fontSize: 11, fontWeight: 500, color: '#9A9AA0' }}>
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 11, color: '#d4d4d8' }}>
                {stages['db_execution']?.status === 'skipped' ? (
                  <Lock size={14} color="#FF0000" />
                ) : (
                  <Database size={14} color="#9A9AA0" />
                )}
                <span>SQLite Clinical DB</span>
              </div>
            </NodeCard>
          </div>

          <div
            style={{
              padding: 12,
              borderRadius: 10,
              border: '1px solid rgba(87, 10, 10, 0.5)',
              background: '#171718',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 11,
              color: '#d4d4d8',
            }}
          >
            <Database size={14} color="#15FF00" />
            <div>
              <div style={{ fontWeight: 500, color: '#ffffff' }}>Audit Storage</div>
              <div style={{ color: '#9A9AA0' }}>Hash-chained DB</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
