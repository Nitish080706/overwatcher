import React from 'react';
import { Activity, Play, Clock } from 'lucide-react';
import { BenchmarkResponse, TimingsBreakdown } from '../types';
import { Dropdown } from './Dropdown';

interface PerformancePanelProps {
  timings: TimingsBreakdown;
  benchmark: BenchmarkResponse | null;
  benchmarkLoading: boolean;
  onRunBenchmark: (iterations: number, useGemini: boolean) => void;
}

const MODULE_LABELS: Array<{ key: keyof TimingsBreakdown; label: string; category: 'agent' | 'overwatcher' | 'db' }> = [
  { key: 'agent_processing_ms', label: 'Gemini LLM Agent', category: 'agent' },
  { key: 'intent_parser_ms', label: 'Intent Parser', category: 'overwatcher' },
  { key: 'identity_verifier_ms', label: 'Identity & Device Verifier', category: 'overwatcher' },
  { key: 'prompt_injection_ms', label: 'Prompt Injection Detector', category: 'overwatcher' },
  { key: 'risk_scoring_ms', label: 'Risk Scoring Engine', category: 'overwatcher' },
  { key: 'consistency_checker_ms', label: 'Consistency Checker', category: 'overwatcher' },
  { key: 'trust_memory_ms', label: 'Behavioral Trust Memory', category: 'overwatcher' },
  { key: 'behavior_analyzer_ms', label: 'Behavior Analyzer (HMM)', category: 'overwatcher' },
  { key: 'policy_engine_ms', label: 'Dynamic Policy Engine', category: 'overwatcher' },
  { key: 'ueg_verification_ms', label: 'UEG Verifier & Ticket', category: 'overwatcher' },
  { key: 'db_execution_ms', label: 'Database Execution', category: 'db' },
  { key: 'execution_monitor_ms', label: 'Execution Monitor', category: 'overwatcher' },
  { key: 'audit_logger_ms', label: 'Audit Logger (Hash Chain)', category: 'overwatcher' },
];

export const PerformancePanel: React.FC<PerformancePanelProps> = ({
  timings,
  benchmark,
  benchmarkLoading,
  onRunBenchmark,
}) => {
  const [iterations, setIterations] = React.useState(3);
  const [useGemini, setUseGemini] = React.useState(false);

  const overwatcherRows = MODULE_LABELS.filter((m) => m.category === 'overwatcher')
    .map((m) => ({ ...m, ms: timings[m.key] ?? 0 }))
    .sort((a, b) => b.ms - a.ms);

  const maxOwMs = Math.max(1, ...overwatcherRows.map((r) => r.ms));

  const top5Bars = overwatcherRows.slice(0, 5);
  const barMax = Math.max(1, ...top5Bars.map((b) => b.ms));

  const owTotal = timings.total_overwatcher_ms ?? 0;
  const agentTotal = timings.agent_processing_ms ?? 0;
  const dbTotal = timings.db_execution_ms ?? 0;
  const sumTotal = Math.max(0.01, owTotal + agentTotal + dbTotal);
  const owPct = Math.round((owTotal / sumTotal) * 100);
  const agentPct = Math.round((agentTotal / sumTotal) * 100);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>
      {/* Module Latency Breakdown */}
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-main)',
          borderRadius: 14,
          padding: 18,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={16} color="var(--text-primary)" />
            <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--text-primary)' }}>
              Module Latency Breakdown
            </span>
          </div>
          <span className="mono" style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-allow)' }}>
            {(timings.total_overwatcher_ms ?? 0).toFixed(1)} ms
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          {overwatcherRows.map((row) => {
            const pct = Math.min(100, (row.ms / maxOwMs) * 100);
            return (
              <div key={row.key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 5 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{row.label}</span>
                  <span className="mono" style={{ color: 'var(--text-primary)' }}>
                    {row.ms.toFixed(1)} ms
                  </span>
                </div>
                <div
                  style={{
                    height: 4,
                    background: 'var(--bg-subcard)',
                    borderRadius: 999,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${pct > 0 ? Math.max(6, pct) : 0}%`,
                      height: '100%',
                      background: row.ms > 50 ? 'var(--bar-warn-gradient)' : 'var(--bar-gradient)',
                      borderRadius: 999,
                      transition: 'width 420ms cubic-bezier(0.34, 1.32, 0.64, 1)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Column: Baseline vs Overwatcher + Overview Graph */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Baseline vs. OVERWATCHER Benchmark */}
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-main)',
            borderRadius: 14,
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Activity size={16} color="var(--text-primary)" />
                <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--text-primary)' }}>
                  Baseline vs Overwatcher
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <label style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', textTransform: 'uppercase' }}>
                  <input
                    type="checkbox"
                    checked={useGemini}
                    onChange={(e) => setUseGemini(e.target.checked)}
                    style={{ accentColor: 'var(--accent-allow)' }}
                  />
                  Include Gemini
                </label>
                <Dropdown
                  ariaLabel="Benchmark iterations"
                  direction="down"
                  align="right"
                  menuMinWidth={110}
                  value={String(iterations)}
                  onChange={(val) => setIterations(Number(val))}
                  triggerStyle={{
                    background: '#570A0A',
                    color: '#ffffff',
                    borderRadius: 6,
                    padding: '4px 10px',
                    fontSize: 11,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                  }}
                  options={[
                    { value: '3', label: '3 RUNS' },
                    { value: '5', label: '5 RUNS' },
                    { value: '10', label: '10 RUNS' },
                  ]}
                />
                <button
                  type="button"
                  disabled={benchmarkLoading}
                  onClick={() => onRunBenchmark(iterations, useGemini)}
                  title={benchmarkLoading ? 'Running benchmark...' : 'Run benchmark'}
                  className="interactive-bounce"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    border: '1px solid var(--accent-allow)',
                    background: benchmarkLoading ? 'var(--bg-subcard)' : 'transparent',
                    color: benchmarkLoading ? 'var(--text-muted)' : 'var(--accent-allow)',
                    cursor: benchmarkLoading ? 'not-allowed' : 'pointer',
                  }}
                >
                  <Play size={14} fill={benchmarkLoading ? 'none' : 'currentColor'} />
                </button>
              </div>
            </div>

            {benchmark ? (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--text-primary)', color: 'var(--text-secondary)', textAlign: 'left' }}>
                    <th style={{ padding: '8px 4px', fontWeight: 500, fontSize: 11, textTransform: 'uppercase' }}>
                      Metrics ({benchmark.iterations} runs)
                    </th>
                    <th style={{ padding: '8px 4px', fontWeight: 500, fontSize: 11, textTransform: 'uppercase' }}>Avg</th>
                    <th style={{ padding: '8px 4px', fontWeight: 500, fontSize: 11, textTransform: 'uppercase' }}>Median</th>
                    <th style={{ padding: '8px 4px', fontWeight: 500, fontSize: 11, textTransform: 'uppercase' }}>p95</th>
                  </tr>
                </thead>
                <tbody className="mono">
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '9px 4px', fontFamily: 'IBM Plex Sans, sans-serif', color: 'var(--text-primary)' }}>
                      Without Overwatcher
                    </td>
                    <td style={{ padding: '9px 4px' }}>{benchmark.without_overwatcher.total.avg_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px' }}>{benchmark.without_overwatcher.total.median_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px' }}>{benchmark.without_overwatcher.total.p95_ms.toFixed(1)} ms</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '9px 4px', fontFamily: 'IBM Plex Sans, sans-serif', color: 'var(--text-primary)' }}>
                      With Overwatcher
                    </td>
                    <td style={{ padding: '9px 4px' }}>{benchmark.with_overwatcher.total.avg_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px' }}>{benchmark.with_overwatcher.total.median_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px' }}>{benchmark.with_overwatcher.total.p95_ms.toFixed(1)} ms</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '9px 4px', fontFamily: 'IBM Plex Sans, sans-serif', color: 'var(--accent-allow)', fontWeight: 600 }}>
                      Security overhead
                    </td>
                    <td style={{ padding: '9px 4px', color: 'var(--accent-allow)' }}>{benchmark.with_overwatcher.overwatcher_overhead.avg_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px', color: 'var(--accent-allow)' }}>{benchmark.with_overwatcher.overwatcher_overhead.median_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px', color: 'var(--accent-allow)' }}>{benchmark.with_overwatcher.overwatcher_overhead.p95_ms.toFixed(1)} ms</td>
                  </tr>
                  <tr>
                    <td style={{ padding: '9px 4px', fontFamily: 'IBM Plex Sans, sans-serif', color: 'var(--text-secondary)' }}>
                      Database Execution
                    </td>
                    <td style={{ padding: '9px 4px', color: 'var(--text-secondary)' }}>{benchmark.without_overwatcher.db.avg_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px', color: 'var(--text-secondary)' }}>{benchmark.without_overwatcher.db.median_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px', color: 'var(--text-secondary)' }}>{benchmark.without_overwatcher.db.p95_ms.toFixed(1)} ms</td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <div
                style={{
                  padding: 24,
                  textAlign: 'center',
                  color: 'var(--text-muted)',
                  border: '1px dashed var(--border-strong)',
                  borderRadius: 10,
                  fontSize: 12,
                }}
              >
                Click the green play button to measure average, median, and p95 latency with and without OVERWATCHER.
              </div>
            )}
          </div>

          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 12 }}>
            Measured on backend via <span className="mono">time.perf_counter</span>
          </div>
        </div>

        {/* Overview of benchmarks Graph */}
        <div>
          <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 8 }}>
            Overview of benchmarks Graph
          </div>
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-main)',
              borderRadius: 14,
              padding: 18,
              display: 'grid',
              gridTemplateColumns: '1.2fr 0.8fr',
              gap: 16,
              alignItems: 'center',
            }}
          >
            {/* Bar + Trend Line Chart */}
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 10 }}>
                Top Modules Latency Profile (ms)
              </div>
              <svg width="100%" height="120" viewBox="0 0 220 120" aria-label="Module latency bar and trend chart">
                {top5Bars.map((item, idx) => {
                  const x = 16 + idx * 40;
                  const h = Math.max(12, Math.round((item.ms / barMax) * 65));
                  const y = 105 - h;
                  return (
                    <g key={item.key}>
                      <rect
                        x={x}
                        y={y}
                        width={16}
                        height={h}
                        rx={3}
                        fill={idx === 0 ? 'var(--accent-allow)' : 'var(--text-primary)'}
                        opacity={idx === 0 ? 0.9 : 0.78}
                      />
                      <text
                        x={x + 8}
                        y={117}
                        textAnchor="middle"
                        fill="var(--text-muted)"
                        fontSize="8"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        M{idx + 1}
                      </text>
                    </g>
                  );
                })}
                <polyline
                  fill="none"
                  stroke="#570A0A"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={top5Bars
                    .map((item, idx) => {
                      const x = 24 + idx * 40;
                      const h = Math.max(12, Math.round((item.ms / barMax) * 65));
                      const y = Math.max(12, 92 - h);
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
                {top5Bars.map((item, idx) => {
                  const x = 24 + idx * 40;
                  const h = Math.max(12, Math.round((item.ms / barMax) * 65));
                  const y = Math.max(12, 92 - h);
                  return (
                    <circle
                      key={`dot-${item.key}`}
                      cx={x}
                      cy={y}
                      r={4}
                      fill="var(--accent-allow)"
                      stroke="var(--bg-card)"
                      strokeWidth="1.5"
                    />
                  );
                })}
              </svg>
            </div>

            {/* Donut / Share Chart */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              <svg width="104" height="104" viewBox="0 0 100 100" aria-label="Latency share donut chart">
                <circle cx="50" cy="50" r="36" fill="none" stroke="var(--bg-subcard)" strokeWidth="14" />
                <circle
                  cx="50"
                  cy="50"
                  r="36"
                  fill="none"
                  stroke="#570A0A"
                  strokeWidth="14"
                  strokeDasharray={`${(agentPct / 100) * 226} 226`}
                  transform="rotate(-90 50 50)"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="36"
                  fill="none"
                  stroke="var(--accent-allow)"
                  strokeWidth="14"
                  strokeDasharray={`${(owPct / 100) * 226} 226`}
                  strokeDashoffset={-((agentPct / 100) * 226)}
                  transform="rotate(-90 50 50)"
                />
                <text
                  x="50"
                  y="48"
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize="13"
                  fontWeight="600"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {owPct}%
                </text>
                <text
                  x="50"
                  y="60"
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize="7.5"
                >
                  OVERWATCHER
                </text>
              </svg>
              <div style={{ display: 'flex', gap: 10, fontSize: 10, color: 'var(--text-secondary)' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent-allow)' }} />
                  OW
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#570A0A' }} />
                  Agent
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
