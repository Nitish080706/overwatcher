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
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
      {/* Left: Module Latency Breakdown */}
      <div
        style={{
          background: '#111317',
          border: '1px solid #1f232b',
          borderRadius: 10,
          padding: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={15} color="#9ca3af" />
            <span style={{ fontSize: 13, fontWeight: 600 }}>OVERWATCHER Module Latency Breakdown</span>
          </div>
          <span className="mono" style={{ fontSize: 11, color: '#22c55e' }}>
            Total Overhead: {(timings.total_overwatcher_ms ?? 0).toFixed(2)} ms
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {overwatcherRows.map((row) => {
            const pct = Math.min(100, (row.ms / maxOwMs) * 100);
            return (
              <div key={row.key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                  <span style={{ color: '#d1d5db' }}>{row.label}</span>
                  <span className="mono" style={{ color: '#9ca3af' }}>
                    {row.ms.toFixed(2)} ms
                  </span>
                </div>
                <div style={{ height: 5, background: '#1b1f27', borderRadius: 3, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      background: row.ms > 50 ? '#f59e0b' : '#22c55e',
                      borderRadius: 3,
                      transition: 'width 0.25s ease',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: With vs Without OVERWATCHER Benchmark */}
      <div
        style={{
          background: '#111317',
          border: '1px solid #1f232b',
          borderRadius: 10,
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={15} color="#9ca3af" />
              <span style={{ fontSize: 13, fontWeight: 600 }}>Baseline vs. OVERWATCHER Benchmark</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label style={{ fontSize: 11, color: '#9ca3af', display: 'flex', alignItems: 'center', gap: 4 }}>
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
                  background: '#0b0c0e',
                  border: '1px solid #262a33',
                  color: '#e5e7eb',
                  borderRadius: 6,
                  padding: '3px 7px',
                  fontSize: 11,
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
                  gap: 5,
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: '1px solid #2c313c',
                  background: benchmarkLoading ? '#1a1d24' : '#f3f4f6',
                  color: benchmarkLoading ? '#6b7280' : '#0b0c0e',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: benchmarkLoading ? 'not-allowed' : 'pointer',
                }}
              >
                <Play size={11} />
                {benchmarkLoading ? 'Running...' : 'Run Benchmark'}
              </button>
            </div>
          </div>

          {benchmark ? (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #1f232b', color: '#6b7280', textAlign: 'left' }}>
                  <th style={{ padding: '7px 4px' }}>Metric ({benchmark.iterations} runs)</th>
                  <th style={{ padding: '7px 4px' }}>Avg</th>
                  <th style={{ padding: '7px 4px' }}>Median</th>
                  <th style={{ padding: '7px 4px' }}>p95</th>
                </tr>
              </thead>
              <tbody className="mono">
                <tr style={{ borderBottom: '1px solid #181b22' }}>
                  <td style={{ padding: '8px 4px', fontFamily: 'Inter, sans-serif', color: '#d1d5db' }}>
                    Without OVERWATCHER (Total)
                  </td>
                  <td style={{ padding: '8px 4px' }}>{benchmark.without_overwatcher.total.avg_ms} ms</td>
                  <td style={{ padding: '8px 4px' }}>{benchmark.without_overwatcher.total.median_ms} ms</td>
                  <td style={{ padding: '8px 4px' }}>{benchmark.without_overwatcher.total.p95_ms} ms</td>
                </tr>
                <tr style={{ borderBottom: '1px solid #181b22' }}>
                  <td style={{ padding: '8px 4px', fontFamily: 'Inter, sans-serif', color: '#d1d5db' }}>
                    With OVERWATCHER (Total)
                  </td>
                  <td style={{ padding: '8px 4px', color: '#38bdf8' }}>{benchmark.with_overwatcher.total.avg_ms} ms</td>
                  <td style={{ padding: '8px 4px', color: '#38bdf8' }}>{benchmark.with_overwatcher.total.median_ms} ms</td>
                  <td style={{ padding: '8px 4px', color: '#38bdf8' }}>{benchmark.with_overwatcher.total.p95_ms} ms</td>
                </tr>
                <tr style={{ borderBottom: '1px solid #181b22' }}>
                  <td style={{ padding: '8px 4px', fontFamily: 'Inter, sans-serif', color: '#22c55e', fontWeight: 600 }}>
                    OVERWATCHER Security Overhead
                  </td>
                  <td style={{ padding: '8px 4px', color: '#22c55e' }}>{benchmark.with_overwatcher.overwatcher_overhead.avg_ms} ms</td>
                  <td style={{ padding: '8px 4px', color: '#22c55e' }}>{benchmark.with_overwatcher.overwatcher_overhead.median_ms} ms</td>
                  <td style={{ padding: '8px 4px', color: '#22c55e' }}>{benchmark.with_overwatcher.overwatcher_overhead.p95_ms} ms</td>
                </tr>
                <tr>
                  <td style={{ padding: '8px 4px', fontFamily: 'Inter, sans-serif', color: '#9ca3af' }}>
                    Database Execution Only
                  </td>
                  <td style={{ padding: '8px 4px', color: '#9ca3af' }}>{benchmark.without_overwatcher.db.avg_ms} ms</td>
                  <td style={{ padding: '8px 4px', color: '#9ca3af' }}>{benchmark.without_overwatcher.db.median_ms} ms</td>
                  <td style={{ padding: '8px 4px', color: '#9ca3af' }}>{benchmark.without_overwatcher.db.p95_ms} ms</td>
                </tr>
              </tbody>
            </table>
          ) : (
            <div
              style={{
                padding: 28,
                textAlign: 'center',
                color: '#6b7280',
                border: '1px dashed #1f232b',
                borderRadius: 8,
                fontSize: 12,
              }}
            >
              Click <strong>Run Benchmark</strong> to measure actual average, median, and p95 latency
              with and without OVERWATCHER.
            </div>
          )}
        </div>

        <div style={{ fontSize: 10, color: '#6b7280', marginTop: 10 }}>
          All timings measured on backend via monotonic clock (<span className="mono">time.perf_counter</span>).
        </div>
      </div>
    </div>
  );
};
