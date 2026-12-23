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

  // Data for Overview of benchmarks Graph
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
          background: '#000000',
          border: '1px solid rgba(87, 10, 10, 0.55)',
          borderRadius: 14,
          padding: 18,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={16} color="#ffffff" />
            <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              Module Latency Breakdown
            </span>
          </div>
          <span className="mono" style={{ fontSize: 12, fontWeight: 600, color: '#15FF00' }}>
            {(timings.total_overwatcher_ms ?? 0).toFixed(1)} ms
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          {overwatcherRows.map((row) => {
            const pct = Math.min(100, (row.ms / maxOwMs) * 100);
            return (
              <div key={row.key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 5 }}>
                  <span style={{ color: '#d4d4d8' }}>{row.label}</span>
                  <span className="mono" style={{ color: '#ffffff' }}>
                    {row.ms.toFixed(1)} ms
                  </span>
                </div>
                <div
                  style={{
                    height: 4,
                    background: '#171718',
                    borderRadius: 999,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${pct > 0 ? Math.max(6, pct) : 0}%`,
                      height: '100%',
                      background: row.ms > 50
                        ? 'linear-gradient(90deg, #FF0000 0%, #ff7b00 50%, #ffffff 100%)'
                        : 'linear-gradient(90deg, #570A0A 0%, #a31c1c 28%, #ffffff 100%)',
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
            background: '#000000',
            border: '1px solid rgba(87, 10, 10, 0.55)',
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
                <Activity size={16} color="#ffffff" />
                <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                  Baseline vs Overwatcher
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <label style={{ fontSize: 11, color: '#d4d4d8', display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', textTransform: 'uppercase' }}>
                  <input
                    type="checkbox"
                    checked={useGemini}
                    onChange={(e) => setUseGemini(e.target.checked)}
                    style={{ accentColor: '#15FF00' }}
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
                    border: '1px solid rgba(21, 255, 0, 0.45)',
                    background: benchmarkLoading ? '#171718' : 'rgba(21, 255, 0, 0.12)',
                    color: benchmarkLoading ? '#9A9AA0' : '#15FF00',
                    cursor: benchmarkLoading ? 'not-allowed' : 'pointer',
                  }}
                >
                  <Play size={14} fill={benchmarkLoading ? 'none' : '#15FF00'} />
                </button>
              </div>
            </div>

            {benchmark ? (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.85)', color: '#d4d4d8', textAlign: 'left' }}>
                    <th style={{ padding: '8px 4px', fontWeight: 500, fontSize: 11, textTransform: 'uppercase' }}>
                      Metrics ({benchmark.iterations} runs)
                    </th>
                    <th style={{ padding: '8px 4px', fontWeight: 500, fontSize: 11, textTransform: 'uppercase' }}>Avg</th>
                    <th style={{ padding: '8px 4px', fontWeight: 500, fontSize: 11, textTransform: 'uppercase' }}>Median</th>
                    <th style={{ padding: '8px 4px', fontWeight: 500, fontSize: 11, textTransform: 'uppercase' }}>p95</th>
                  </tr>
                </thead>
                <tbody className="mono">
                  <tr style={{ borderBottom: '1px solid rgba(87, 10, 10, 0.35)' }}>
                    <td style={{ padding: '9px 4px', fontFamily: 'IBM Plex Sans, sans-serif', color: '#ffffff' }}>
                      Without Overwatcher
                    </td>
                    <td style={{ padding: '9px 4px' }}>{benchmark.without_overwatcher.total.avg_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px' }}>{benchmark.without_overwatcher.total.median_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px' }}>{benchmark.without_overwatcher.total.p95_ms.toFixed(1)} ms</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid rgba(87, 10, 10, 0.35)' }}>
                    <td style={{ padding: '9px 4px', fontFamily: 'IBM Plex Sans, sans-serif', color: '#ffffff' }}>
                      With Overwatcher
                    </td>
                    <td style={{ padding: '9px 4px' }}>{benchmark.with_overwatcher.total.avg_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px' }}>{benchmark.with_overwatcher.total.median_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px' }}>{benchmark.with_overwatcher.total.p95_ms.toFixed(1)} ms</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid rgba(87, 10, 10, 0.35)' }}>
                    <td style={{ padding: '9px 4px', fontFamily: 'IBM Plex Sans, sans-serif', color: '#15FF00', fontWeight: 600 }}>
                      Security overhead
                    </td>
                    <td style={{ padding: '9px 4px', color: '#15FF00' }}>{benchmark.with_overwatcher.overwatcher_overhead.avg_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px', color: '#15FF00' }}>{benchmark.with_overwatcher.overwatcher_overhead.median_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px', color: '#15FF00' }}>{benchmark.with_overwatcher.overwatcher_overhead.p95_ms.toFixed(1)} ms</td>
                  </tr>
                  <tr>
                    <td style={{ padding: '9px 4px', fontFamily: 'IBM Plex Sans, sans-serif', color: '#d4d4d8' }}>
                      Database Execution
                    </td>
                    <td style={{ padding: '9px 4px', color: '#d4d4d8' }}>{benchmark.without_overwatcher.db.avg_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px', color: '#d4d4d8' }}>{benchmark.without_overwatcher.db.median_ms.toFixed(1)} ms</td>
                    <td style={{ padding: '9px 4px', color: '#d4d4d8' }}>{benchmark.without_overwatcher.db.p95_ms.toFixed(1)} ms</td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <div
                style={{
                  padding: 24,
                  textAlign: 'center',
                  color: '#9A9AA0',
                  border: '1px dashed rgba(87, 10, 10, 0.65)',
                  borderRadius: 10,
                  fontSize: 12,
                }}
              >
                Click the green play button to measure average, median, and p95 latency with and without OVERWATCHER.
              </div>
            )}
          </div>

          <div style={{ fontSize: 11, color: '#9A9AA0', marginTop: 12 }}>
            Measured on backend via <span className="mono">time.perf_counter</span>
          </div>
        </div>

        {/* Overview of benchmarks Graph */}
        <div>
          <div style={{ fontSize: 12, fontWeight: 500, color: '#d4d4d8', marginBottom: 8 }}>
            Overview of benchmarks Graph
          </div>
          <div
            style={{
              background: '#000000',
              border: '1px solid rgba(87, 10, 10, 0.55)',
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
              <div style={{ fontSize: 11, color: '#9A9AA0', marginBottom: 10 }}>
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
                        fill={idx === 0 ? '#15FF00' : '#ffffff'}
                        opacity={idx === 0 ? 0.9 : 0.85}
                      />
                      <text
                        x={x + 8}
                        y={117}
                        textAnchor="middle"
                        fill="#9A9AA0"
                        fontSize="8"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        M{idx + 1}
                      </text>
                    </g>
                  );
                })}
                {/* Trend line */}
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
                      fill="#15FF00"
                      stroke="#000000"
                      strokeWidth="1.5"
                    />
                  );
                })}
              </svg>
            </div>

            {/* Donut / Share Chart */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              <svg width="104" height="104" viewBox="0 0 100 100" aria-label="Latency share donut chart">
                <circle cx="50" cy="50" r="36" fill="none" stroke="#171718" strokeWidth="14" />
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
                  stroke="#15FF00"
                  strokeWidth="14"
                  strokeDasharray={`${(owPct / 100) * 226} 226`}
                  strokeDashoffset={-((agentPct / 100) * 226)}
                  transform="rotate(-90 50 50)"
                />
                <text
                  x="50"
                  y="48"
                  textAnchor="middle"
                  fill="#ffffff"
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
                  fill="#9A9AA0"
                  fontSize="7.5"
                >
                  OVERWATCHER
                </text>
              </svg>
              <div style={{ display: 'flex', gap: 10, fontSize: 10, color: '#d4d4d8' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#15FF00' }} />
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
