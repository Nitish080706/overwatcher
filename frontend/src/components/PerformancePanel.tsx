import React from 'react';
import { Activity, Play, Clock } from 'lucide-react';
import { BenchmarkResponse, TimingsBreakdown } from '../types';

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
  const [iterations, setIterations] = React.useState(5);
  const [useGemini, setUseGemini] = React.useState(false);

  const overwatcherRows = MODULE_LABELS.filter((m) => m.category === 'overwatcher')
    .map((m) => ({ ...m, ms: timings[m.key] ?? 0 }))
    .sort((a, b) => b.ms - a.ms);

  const maxOwMs = Math.max(1, ...overwatcherRows.map((r) => r.ms));

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
      {/* Module Latency Breakdown */}
      <div
        style={{
          background: '#13171e',
          border: '1px solid rgba(226, 232, 240, 0.08)',
          borderRadius: 12,
          padding: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={14} color="#94a3b8" />
            <span style={{ fontSize: 13, fontWeight: 600 }}>Module latency breakdown</span>
          </div>
          <span className="mono" style={{ fontSize: 12, color: '#10b981' }}>
            {(timings.total_overwatcher_ms ?? 0).toFixed(1)} ms
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {overwatcherRows.map((row) => {
            const pct = Math.min(100, (row.ms / maxOwMs) * 100);
            return (
              <div key={row.key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                  <span style={{ color: '#e5e9f0' }}>{row.label}</span>
                  <span className="mono" style={{ color: '#94a3b8' }}>
                    {row.ms.toFixed(1)} ms
                  </span>
                </div>
                <div style={{ height: 4, background: '#191e27', borderRadius: 2, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      background: row.ms > 50 ? '#d97706' : '#10b981',
                      borderRadius: 2,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Baseline vs. OVERWATCHER Benchmark */}
      <div
        style={{
          background: '#13171e',
          border: '1px solid rgba(226, 232, 240, 0.08)',
          borderRadius: 12,
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={14} color="#94a3b8" />
              <span style={{ fontSize: 13, fontWeight: 600 }}>Baseline vs OVERWATCHER</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label style={{ fontSize: 12, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 4 }}>
                <input
                  type="checkbox"
                  checked={useGemini}
                  onChange={(e) => setUseGemini(e.target.checked)}
                />
                Include Gemini
              </label>
              <select
                value={iterations}
                onChange={(e) => setIterations(Number(e.target.value))}
                style={{
                  background: '#0c0e12',
                  border: '1px solid rgba(226, 232, 240, 0.14)',
                  color: '#e5e9f0',
                  borderRadius: 6,
                  padding: '4px 8px',
                  fontSize: 12,
                }}
              >
                <option value={3}>3 runs</option>
                <option value={5}>5 runs</option>
                <option value={10}>10 runs</option>
              </select>
              <button
                type="button"
                disabled={benchmarkLoading}
                onClick={() => onRunBenchmark(iterations, useGemini)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 12px',
                  borderRadius: 6,
                  border: '1px solid rgba(226, 232, 240, 0.14)',
                  background: benchmarkLoading ? '#191e27' : '#e5e9f0',
                  color: benchmarkLoading ? '#64748b' : '#0c0e12',
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: benchmarkLoading ? 'not-allowed' : 'pointer',
                }}
              >
                <Play size={14} />
                {benchmarkLoading ? 'Running' : 'Run benchmark'}
              </button>
            </div>
          </div>

          {benchmark ? (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(226, 232, 240, 0.08)', color: '#64748b', textAlign: 'left' }}>
                  <th style={{ padding: '8px 4px', fontWeight: 500 }}>Metric ({benchmark.iterations} runs)</th>
                  <th style={{ padding: '8px 4px', fontWeight: 500 }}>Avg</th>
                  <th style={{ padding: '8px 4px', fontWeight: 500 }}>Median</th>
                  <th style={{ padding: '8px 4px', fontWeight: 500 }}>p95</th>
                </tr>
              </thead>
              <tbody className="mono">
                <tr style={{ borderBottom: '1px solid rgba(226, 232, 240, 0.05)' }}>
                  <td style={{ padding: '8px 4px', fontFamily: 'IBM Plex Sans, sans-serif', color: '#e5e9f0' }}>
                    Without OVERWATCHER
                  </td>
                  <td style={{ padding: '8px 4px' }}>{benchmark.without_overwatcher.total.avg_ms.toFixed(1)} ms</td>
                  <td style={{ padding: '8px 4px' }}>{benchmark.without_overwatcher.total.median_ms.toFixed(1)} ms</td>
                  <td style={{ padding: '8px 4px' }}>{benchmark.without_overwatcher.total.p95_ms.toFixed(1)} ms</td>
                </tr>
                <tr style={{ borderBottom: '1px solid rgba(226, 232, 240, 0.05)' }}>
                  <td style={{ padding: '8px 4px', fontFamily: 'IBM Plex Sans, sans-serif', color: '#e5e9f0' }}>
                    With OVERWATCHER
                  </td>
                  <td style={{ padding: '8px 4px' }}>{benchmark.with_overwatcher.total.avg_ms.toFixed(1)} ms</td>
                  <td style={{ padding: '8px 4px' }}>{benchmark.with_overwatcher.total.median_ms.toFixed(1)} ms</td>
                  <td style={{ padding: '8px 4px' }}>{benchmark.with_overwatcher.total.p95_ms.toFixed(1)} ms</td>
                </tr>
                <tr style={{ borderBottom: '1px solid rgba(226, 232, 240, 0.05)' }}>
                  <td style={{ padding: '8px 4px', fontFamily: 'IBM Plex Sans, sans-serif', color: '#10b981', fontWeight: 500 }}>
                    Security overhead
                  </td>
                  <td style={{ padding: '8px 4px', color: '#10b981' }}>{benchmark.with_overwatcher.overwatcher_overhead.avg_ms.toFixed(1)} ms</td>
                  <td style={{ padding: '8px 4px', color: '#10b981' }}>{benchmark.with_overwatcher.overwatcher_overhead.median_ms.toFixed(1)} ms</td>
                  <td style={{ padding: '8px 4px', color: '#10b981' }}>{benchmark.with_overwatcher.overwatcher_overhead.p95_ms.toFixed(1)} ms</td>
                </tr>
                <tr>
                  <td style={{ padding: '8px 4px', fontFamily: 'IBM Plex Sans, sans-serif', color: '#94a3b8' }}>
                    Database execution
                  </td>
                  <td style={{ padding: '8px 4px', color: '#94a3b8' }}>{benchmark.without_overwatcher.db.avg_ms.toFixed(1)} ms</td>
                  <td style={{ padding: '8px 4px', color: '#94a3b8' }}>{benchmark.without_overwatcher.db.median_ms.toFixed(1)} ms</td>
                  <td style={{ padding: '8px 4px', color: '#94a3b8' }}>{benchmark.without_overwatcher.db.p95_ms.toFixed(1)} ms</td>
                </tr>
              </tbody>
            </table>
          ) : (
            <div
              style={{
                padding: 24,
                textAlign: 'center',
                color: '#64748b',
                border: '1px dashed rgba(226, 232, 240, 0.1)',
                borderRadius: 8,
                fontSize: 12,
              }}
            >
              Run a benchmark to measure average, median, and p95 latency with and without OVERWATCHER.
            </div>
          )}
        </div>

        <div style={{ fontSize: 11, color: '#64748b', marginTop: 12 }}>
          Measured on backend via <span className="mono">time.perf_counter</span>
        </div>
      </div>
    </div>
  );
};
