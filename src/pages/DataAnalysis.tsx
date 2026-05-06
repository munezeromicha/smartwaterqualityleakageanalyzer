import { useEffect, useMemo, useState } from 'react';
import { Activity, Brain, Database, FileCode2, LineChart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type ApiResponse<T> = {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
};

type AnalysisReport = {
  generated_at_utc: string;
  row_count_source: number;
  row_count_after_cleaning: number;
  row_count_after_augmentation: number;
  augmentation_multiplier: number;
  summary_statistics: Record<string, unknown>;
  group_statistics_by_class: Record<string, unknown>;
  correlation_matrix: Record<string, unknown>;
  outliers_removed: Record<string, unknown>;
  binary_indicators: Record<string, unknown>;
  ml_results: Record<string, unknown>;
  decision_logic?: Record<string, unknown>;
  notes: string[];
};

async function fetchLatestReport(): Promise<AnalysisReport | null> {
  const res = await fetch('/api/analysis/latest');
  const json = (await res.json()) as ApiResponse<AnalysisReport>;
  if (!res.ok || !json.success || !json.data) return null;
  return json.data;
}

function prettyJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function heatColor(value: number): string {
  // value in [-1, 1] -> red (negative) / gray (0) / green (positive)
  const v = clamp(value, -1, 1);
  const intensity = Math.round(Math.abs(v) * 140); // 0..140
  if (Number.isNaN(intensity)) return 'transparent';
  if (v > 0) return `rgba(34, 197, 94, ${0.10 + intensity / 400})`; // green
  if (v < 0) return `rgba(239, 68, 68, ${0.10 + intensity / 400})`; // red
  return 'rgba(148, 163, 184, 0.18)'; // slate
}

type AccuracyRow = {
  task: 'Safe water' | 'Leak detected';
  'Logistic Regression': number;
  'Random Forest': number;
};

type MlResults = {
  safe_water_prediction?: {
    logistic_regression?: { accuracy?: number };
    random_forest?: { accuracy?: number };
  };
  leak_prediction?: {
    logistic_regression?: { accuracy?: number };
    random_forest?: { accuracy?: number };
  };
};

type ClassificationReportRow = {
  label: string;
  precision: number;
  recall: number;
  f1: number;
  support: number;
};

type ModelDetails = {
  accuracy?: number;
  confusion_matrix?: number[][];
  classification_report?: Record<string, unknown>;
};

type BestModelPick = {
  model?: string | null;
  f1_pos?: number;
  accuracy?: number;
};

type ProbabilityThresholds = {
  safe_water?: number;
  leak_detected?: number;
};

type ModelSelection = {
  safe_water?: BestModelPick;
  leak_detected?: BestModelPick;
  probability_thresholds?: ProbabilityThresholds;
};

function asNumber(value: unknown): number | null {
  const num = typeof value === 'number' ? value : Number.parseFloat(String(value));
  return Number.isFinite(num) ? num : null;
}

function getModelDetails(raw: unknown, key: 'logistic_regression' | 'random_forest'): ModelDetails | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const model = obj[key];
  if (!model || typeof model !== 'object') return null;
  return model as ModelDetails;
}

function buildClassRows(report: unknown): ClassificationReportRow[] {
  if (!report || typeof report !== 'object') return [];
  const obj = report as Record<string, unknown>;

  const rows: ClassificationReportRow[] = [];
  for (const label of ['0', '1']) {
    const entry = obj[label];
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const precision = asNumber(e.precision);
    const recall = asNumber(e.recall);
    const f1 = asNumber(e['f1-score']);
    const support = asNumber(e.support);
    if ([precision, recall, f1, support].some((v) => v === null)) continue;
    rows.push({ label, precision: precision!, recall: recall!, f1: f1!, support: support! });
  }
  return rows;
}

export default function DataAnalysis() {
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchLatestReport();
        if (!cancelled) setReport(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load analysis report.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const generatedAt = useMemo(() => {
    if (!report?.generated_at_utc) return null;
    const date = new Date(report.generated_at_utc);
    return Number.isNaN(date.getTime()) ? report.generated_at_utc : date.toLocaleString();
  }, [report?.generated_at_utc]);

  const correlationView = useMemo(() => {
    const matrix = report?.correlation_matrix as Record<string, Record<string, unknown>> | undefined;
    if (!matrix) return null;

    const rows = Object.keys(matrix);
    if (rows.length === 0) return null;
    const cols = Object.keys(matrix[rows[0]] ?? {});
    if (cols.length === 0) return null;

    const cells = rows.map((row) => {
      const obj = matrix[row] ?? {};
      const rowCells = cols.map((col) => {
        const raw = obj[col];
        const num = typeof raw === 'number' ? raw : Number.parseFloat(String(raw));
        return Number.isFinite(num) ? num : 0;
      });
      return { row, values: rowCells };
    });

    return { rows, cols, cells };
  }, [report?.correlation_matrix]);

  const accuracyData = useMemo<AccuracyRow[] | null>(() => {
    const raw = report?.ml_results as unknown as MlResults | undefined;
    if (!raw) return null;

    const safe = raw.safe_water_prediction;
    const leak = raw.leak_prediction;
    if (!safe || !leak) return null;

    const lrSafe = Number(safe.logistic_regression?.accuracy);
    const rfSafe = Number(safe.random_forest?.accuracy);
    const lrLeak = Number(leak.logistic_regression?.accuracy);
    const rfLeak = Number(leak.random_forest?.accuracy);

    if (![lrSafe, rfSafe, lrLeak, rfLeak].every((v) => Number.isFinite(v))) return null;

    return [
      {
        task: 'Safe water',
        'Logistic Regression': lrSafe,
        'Random Forest': rfSafe,
      },
      {
        task: 'Leak detected',
        'Logistic Regression': lrLeak,
        'Random Forest': rfLeak,
      },
    ];
  }, [report?.ml_results]);

  const mlTables = useMemo(() => {
    const raw = report?.ml_results as unknown as MlResults | undefined;
    if (!raw) return null;

    const safe = raw.safe_water_prediction as unknown;
    const leak = raw.leak_prediction as unknown;

    const safeLR = getModelDetails(safe, 'logistic_regression');
    const safeRF = getModelDetails(safe, 'random_forest');
    const leakLR = getModelDetails(leak, 'logistic_regression');
    const leakRF = getModelDetails(leak, 'random_forest');

    return {
      safe: {
        lr: safeLR,
        rf: safeRF,
        lrRows: buildClassRows(safeLR?.classification_report),
        rfRows: buildClassRows(safeRF?.classification_report),
      },
      leak: {
        lr: leakLR,
        rf: leakRF,
        lrRows: buildClassRows(leakLR?.classification_report),
        rfRows: buildClassRows(leakRF?.classification_report),
      },
    };
  }, [report?.ml_results]);

  const decisionLogic = useMemo(() => {
    const raw = report?.decision_logic;
    if (!raw || typeof raw !== 'object') return null;
    return raw as Record<string, unknown>;
  }, [report?.decision_logic]);

  const decisionTable = useMemo(() => {
    const rules = decisionLogic?.business_rules as Record<string, unknown> | undefined;
    const table = rules?.decision_table;
    return Array.isArray(table) ? (table as Array<Record<string, unknown>>) : null;
  }, [decisionLogic]);

  const modelSelection = useMemo(() => {
    const ms = decisionLogic?.model_selection;
    if (!ms || typeof ms !== 'object') return null;
    return ms as ModelSelection;
  }, [decisionLogic]);

  const recentRecs = useMemo(() => {
    const recs = decisionLogic?.recent_recommendations;
    return Array.isArray(recs) ? (recs as Array<Record<string, unknown>>) : null;
  }, [decisionLogic]);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 space-y-6">
        <div className="glass-card rounded-xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-foreground">Python Data Analysis</h1>
              <p className="text-sm text-muted-foreground mt-1">
                This page is <strong>part of the frontend implementation</strong>. It displays the latest analysis report generated by
                the <code className="mx-1 rounded bg-muted px-1.5 py-0.5">server/analysis</code> backend Python script.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 px-3 py-1">
                  <FileCode2 className="h-3.5 w-3.5" /> Frontend: <code>src/pages/DataAnalysis.tsx</code>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 px-3 py-1">
                  <Database className="h-3.5 w-3.5" /> Backend: <code>server/analysis/analyze.py</code>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 px-3 py-1">
                  <Activity className="h-3.5 w-3.5" /> API: <code>GET /api/analysis/latest</code>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => window.location.reload()}>
                Refresh
              </Button>
              <Button
                onClick={() => {
                  alert(
                    [
                      'Run analysis from CMD:',
                      '',
                      'python -m pip install -r server\\analysis\\requirements.txt',
                      'npm run analysis:python',
                      '',
                      'Then come back and press Refresh.',
                    ].join('\n'),
                  );
                }}
              >
                How to run (CMD)
              </Button>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="glass-card rounded-xl p-6 text-sm text-muted-foreground">Loading analysis report…</div>
        ) : error ? (
          <div className="glass-card rounded-xl p-6 text-sm text-water-danger">{error}</div>
        ) : !report ? (
          <div className="glass-card rounded-xl p-6 space-y-2">
            <p className="text-sm text-muted-foreground">
              No report found yet. Generate it from CMD using:
            </p>
            <pre className="rounded-lg border border-border/60 bg-muted/30 p-3 text-xs overflow-auto">
{`python -m pip install -r server\\analysis\\requirements.txt
npm run analysis:python`}
            </pre>
            <p className="text-xs text-muted-foreground">
              The backend writes <code>server/analysis/report.latest.json</code>, and the API serves it at <code>/api/analysis/latest</code>.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="glass-card rounded-xl p-5">
                <p className="text-xs text-muted-foreground">Generated</p>
                <p className="text-sm font-semibold text-foreground mt-1">{generatedAt ?? '—'}</p>
              </div>
              <div className="glass-card rounded-xl p-5">
                <p className="text-xs text-muted-foreground">Rows (source → clean → augmented)</p>
                <p className="text-sm font-semibold text-foreground mt-1">
                  {report.row_count_source.toLocaleString()} → {report.row_count_after_cleaning.toLocaleString()} →{' '}
                  {report.row_count_after_augmentation.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Augmentation multiplier: ×{report.augmentation_multiplier}
                </p>
              </div>
              <div className="glass-card rounded-xl p-5">
                <p className="text-xs text-muted-foreground">Models compared</p>
                <p className="text-sm font-semibold text-foreground mt-1">Logistic Regression vs Random Forest</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="glass-card rounded-xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <LineChart className="h-4 w-4 text-primary" />
                  <h2 className="text-base font-semibold text-foreground">Summary statistics</h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  Count, mean, std, min, quartiles, max (Python <code>DataFrame.describe()</code>).
                </p>
                <pre className="mt-3 rounded-lg border border-border/60 bg-muted/30 p-3 text-xs overflow-auto max-h-[320px]">
{prettyJson(report.summary_statistics)}
                </pre>
              </div>

              <div className="glass-card rounded-xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Activity className="h-4 w-4 text-primary" />
                  <h2 className="text-base font-semibold text-foreground">Correlation matrix (pretty)</h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  Pearson correlation between <code>flow_l_s</code>, <code>turbidity_ntu</code>, <code>tds_ppm</code>, and <code>ph_value</code>.
                </p>
                {correlationView ? (
                  <div className="mt-3 overflow-auto rounded-lg border border-border/60">
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-muted/40 sticky top-0">
                        <tr>
                          <th className="text-left px-3 py-2 font-semibold text-foreground">Metric</th>
                          {correlationView.cols.map((col) => (
                            <th key={col} className="text-left px-3 py-2 font-semibold text-foreground whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {correlationView.cells.map((row) => (
                          <tr key={row.row} className="border-t border-border/50">
                            <td className="px-3 py-2 font-medium text-foreground whitespace-nowrap">{row.row}</td>
                            {row.values.map((value, idx) => (
                              <td
                                key={`${row.row}-${idx}`}
                                className="px-3 py-2 tabular-nums whitespace-nowrap"
                                // Edge tooling warns on inline styles; keep them minimal and consistent.
                                // If you want this removed entirely, we can switch to CSS vars + utility classes.
                                style={{ backgroundColor: heatColor(value) }}
                                title={`r = ${value.toFixed(4)}`}
                              >
                                {value.toFixed(4)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <pre className="mt-3 rounded-lg border border-border/60 bg-muted/30 p-3 text-xs overflow-auto max-h-[320px]">
{prettyJson(report.correlation_matrix)}
                  </pre>
                )}
              </div>

              <div className="glass-card rounded-xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Database className="h-4 w-4 text-primary" />
                  <h2 className="text-base font-semibold text-foreground">Group analysis</h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  Aggregation by <code>classification</code> (count/mean/std/min/max).
                </p>
                <pre className="mt-3 rounded-lg border border-border/60 bg-muted/30 p-3 text-xs overflow-auto max-h-[320px]">
{prettyJson(report.group_statistics_by_class)}
                </pre>
              </div>

              <div className="glass-card rounded-xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Brain className="h-4 w-4 text-primary" />
                  <h2 className="text-base font-semibold text-foreground">Model accuracy (bar chart)</h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  We compare two models on two tasks. Higher accuracy means the model matched the labels more often on the test split.
                </p>
                {accuracyData ? (
                  <div className="mt-4 h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={accuracyData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="task" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                        <YAxis
                          domain={[0, 1]}
                          tickFormatter={(v) => `${Math.round(v * 100)}%`}
                          tick={{ fontSize: 12 }}
                          stroke="hsl(var(--muted-foreground))"
                        />
                        <Tooltip
                          formatter={(value: number) => `${Math.round(value * 1000) / 10}%`}
                          contentStyle={{
                            backgroundColor: 'hsl(var(--card))',
                            border: '1px solid hsl(var(--border))',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                        />
                        <Legend />
                        <Bar dataKey="Logistic Regression" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="Random Forest" fill="hsl(var(--water-safe))" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <pre className="mt-3 rounded-lg border border-border/60 bg-muted/30 p-3 text-xs overflow-auto max-h-[320px]">
{prettyJson(report.ml_results)}
                  </pre>
                )}

                {mlTables ? (
                  <div className="mt-6 space-y-6">
                    <div className="rounded-xl border border-border/60 bg-background/60 p-4">
                      <p className="text-sm font-semibold text-foreground">Tabular metrics: Safe water</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Class <strong>0</strong> = not safe water, class <strong>1</strong> = safe water.
                      </p>

                      <div className="mt-3 overflow-auto rounded-lg border border-border/60">
                        <table className="w-full text-xs border-collapse">
                          <thead className="bg-muted/40">
                            <tr>
                              <th className="text-left px-3 py-2 font-semibold text-foreground">Model</th>
                              <th className="text-left px-3 py-2 font-semibold text-foreground">Accuracy</th>
                              <th className="text-left px-3 py-2 font-semibold text-foreground">
                                Confusion matrix [[TN, FP],[FN, TP]]
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr className="border-t border-border/50">
                              <td className="px-3 py-2 font-medium text-foreground">Logistic Regression</td>
                              <td className="px-3 py-2 tabular-nums">{mlTables.safe.lr?.accuracy?.toFixed(4) ?? '—'}</td>
                              <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                                {mlTables.safe.lr?.confusion_matrix ? JSON.stringify(mlTables.safe.lr.confusion_matrix) : '—'}
                              </td>
                            </tr>
                            <tr className="border-t border-border/50">
                              <td className="px-3 py-2 font-medium text-foreground">Random Forest</td>
                              <td className="px-3 py-2 tabular-nums">{mlTables.safe.rf?.accuracy?.toFixed(4) ?? '—'}</td>
                              <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                                {mlTables.safe.rf?.confusion_matrix ? JSON.stringify(mlTables.safe.rf.confusion_matrix) : '—'}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="overflow-auto rounded-lg border border-border/60">
                          <table className="w-full text-xs border-collapse">
                            <thead className="bg-muted/40">
                              <tr>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">LogReg class</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">Precision</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">Recall</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">F1</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">Support</th>
                              </tr>
                            </thead>
                            <tbody>
                              {mlTables.safe.lrRows.map((r) => (
                                <tr key={`safe-lr-${r.label}`} className="border-t border-border/50">
                                  <td className="px-3 py-2 font-medium text-foreground">{r.label}</td>
                                  <td className="px-3 py-2 tabular-nums">{r.precision.toFixed(4)}</td>
                                  <td className="px-3 py-2 tabular-nums">{r.recall.toFixed(4)}</td>
                                  <td className="px-3 py-2 tabular-nums">{r.f1.toFixed(4)}</td>
                                  <td className="px-3 py-2 tabular-nums">{Math.round(r.support)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="overflow-auto rounded-lg border border-border/60">
                          <table className="w-full text-xs border-collapse">
                            <thead className="bg-muted/40">
                              <tr>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">RF class</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">Precision</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">Recall</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">F1</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">Support</th>
                              </tr>
                            </thead>
                            <tbody>
                              {mlTables.safe.rfRows.map((r) => (
                                <tr key={`safe-rf-${r.label}`} className="border-t border-border/50">
                                  <td className="px-3 py-2 font-medium text-foreground">{r.label}</td>
                                  <td className="px-3 py-2 tabular-nums">{r.precision.toFixed(4)}</td>
                                  <td className="px-3 py-2 tabular-nums">{r.recall.toFixed(4)}</td>
                                  <td className="px-3 py-2 tabular-nums">{r.f1.toFixed(4)}</td>
                                  <td className="px-3 py-2 tabular-nums">{Math.round(r.support)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-border/60 bg-background/60 p-4">
                      <p className="text-sm font-semibold text-foreground">Tabular metrics: Leak detected</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Class <strong>0</strong> = no leak, class <strong>1</strong> = leak.
                      </p>

                      <div className="mt-3 overflow-auto rounded-lg border border-border/60">
                        <table className="w-full text-xs border-collapse">
                          <thead className="bg-muted/40">
                            <tr>
                              <th className="text-left px-3 py-2 font-semibold text-foreground">Model</th>
                              <th className="text-left px-3 py-2 font-semibold text-foreground">Accuracy</th>
                              <th className="text-left px-3 py-2 font-semibold text-foreground">
                                Confusion matrix [[TN, FP],[FN, TP]]
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr className="border-t border-border/50">
                              <td className="px-3 py-2 font-medium text-foreground">Logistic Regression</td>
                              <td className="px-3 py-2 tabular-nums">{mlTables.leak.lr?.accuracy?.toFixed(4) ?? '—'}</td>
                              <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                                {mlTables.leak.lr?.confusion_matrix ? JSON.stringify(mlTables.leak.lr.confusion_matrix) : '—'}
                              </td>
                            </tr>
                            <tr className="border-t border-border/50">
                              <td className="px-3 py-2 font-medium text-foreground">Random Forest</td>
                              <td className="px-3 py-2 tabular-nums">{mlTables.leak.rf?.accuracy?.toFixed(4) ?? '—'}</td>
                              <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                                {mlTables.leak.rf?.confusion_matrix ? JSON.stringify(mlTables.leak.rf.confusion_matrix) : '—'}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="overflow-auto rounded-lg border border-border/60">
                          <table className="w-full text-xs border-collapse">
                            <thead className="bg-muted/40">
                              <tr>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">LogReg class</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">Precision</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">Recall</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">F1</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">Support</th>
                              </tr>
                            </thead>
                            <tbody>
                              {mlTables.leak.lrRows.map((r) => (
                                <tr key={`leak-lr-${r.label}`} className="border-t border-border/50">
                                  <td className="px-3 py-2 font-medium text-foreground">{r.label}</td>
                                  <td className="px-3 py-2 tabular-nums">{r.precision.toFixed(4)}</td>
                                  <td className="px-3 py-2 tabular-nums">{r.recall.toFixed(4)}</td>
                                  <td className="px-3 py-2 tabular-nums">{r.f1.toFixed(4)}</td>
                                  <td className="px-3 py-2 tabular-nums">{Math.round(r.support)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="overflow-auto rounded-lg border border-border/60">
                          <table className="w-full text-xs border-collapse">
                            <thead className="bg-muted/40">
                              <tr>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">RF class</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">Precision</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">Recall</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">F1</th>
                                <th className="text-left px-3 py-2 font-semibold text-foreground">Support</th>
                              </tr>
                            </thead>
                            <tbody>
                              {mlTables.leak.rfRows.map((r) => (
                                <tr key={`leak-rf-${r.label}`} className="border-t border-border/50">
                                  <td className="px-3 py-2 font-medium text-foreground">{r.label}</td>
                                  <td className="px-3 py-2 tabular-nums">{r.precision.toFixed(4)}</td>
                                  <td className="px-3 py-2 tabular-nums">{r.recall.toFixed(4)}</td>
                                  <td className="px-3 py-2 tabular-nums">{r.f1.toFixed(4)}</td>
                                  <td className="px-3 py-2 tabular-nums">{Math.round(r.support)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}

                <details className="mt-4 rounded-lg border border-border/60 bg-background/50 p-3">
                  <summary className="cursor-pointer text-sm font-semibold text-foreground">Advanced: full ML report JSON</summary>
                  <pre className="mt-3 text-xs overflow-auto max-h-[320px] text-muted-foreground">
{prettyJson(report.ml_results)}
                  </pre>
                </details>
              </div>
            </div>

            {/* Decision Logic (implementation) */}
            {decisionLogic ? (
              <div className="glass-card rounded-xl p-5">
                <h2 className="text-base font-semibold text-foreground">Decision Logic (Implementation)</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  This section turns analysis into actions using <strong>explicit business rules</strong> and <strong>best model selection</strong>.
                  Backend implementation lives in <code>server/analysis/analyze.py</code>.
                </p>

                {modelSelection ? (
                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-border/60 bg-background/60 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Best model: Safe water</p>
                      <p className="mt-1 text-sm text-foreground">
                        {modelSelection.safe_water?.model ?? '—'}{' '}
                        <span className="text-muted-foreground">
                          (F1+ {modelSelection.safe_water?.f1_pos ?? '—'}, Acc {modelSelection.safe_water?.accuracy ?? '—'})
                        </span>
                      </p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Threshold: {modelSelection.probability_thresholds?.safe_water ?? '—'}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/60 bg-background/60 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Best model: Leak detected</p>
                      <p className="mt-1 text-sm text-foreground">
                        {modelSelection.leak_detected?.model ?? '—'}{' '}
                        <span className="text-muted-foreground">
                          (F1+ {modelSelection.leak_detected?.f1_pos ?? '—'}, Acc {modelSelection.leak_detected?.accuracy ?? '—'})
                        </span>
                      </p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Threshold: {modelSelection.probability_thresholds?.leak_detected ?? '—'}
                      </p>
                    </div>
                  </div>
                ) : null}

                {decisionTable ? (
                  <div className="mt-5 overflow-auto rounded-lg border border-border/60">
                    <table className="w-full text-sm border-collapse">
                      <thead className="bg-muted/40 sticky top-0">
                        <tr>
                          <th className="text-left px-3 py-2 font-semibold text-foreground">IF (rule)</th>
                          <th className="text-left px-3 py-2 font-semibold text-foreground whitespace-nowrap">THEN class</th>
                          <th className="text-left px-3 py-2 font-semibold text-foreground whitespace-nowrap">THEN action</th>
                          <th className="text-left px-3 py-2 font-semibold text-foreground">Why</th>
                        </tr>
                      </thead>
                      <tbody>
                        {decisionTable.map((row, idx) => (
                          <tr key={idx} className="border-t border-border/50">
                            <td className="px-3 py-2 text-muted-foreground">{String(row.if ?? '')}</td>
                            <td className="px-3 py-2 font-semibold text-foreground whitespace-nowrap">{String(row.then_class ?? '')}</td>
                            <td className="px-3 py-2 font-medium text-foreground whitespace-nowrap">{String(row.then_action ?? '')}</td>
                            <td className="px-3 py-2 text-muted-foreground">{String(row.why ?? '')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {recentRecs ? (
                  <div className="mt-6">
                    <p className="text-sm font-semibold text-foreground">Recent recommendations (rules vs ML)</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      ML rows include confidence scores (<code>safe_prob</code>, <code>leak_prob</code>). Compare to stored and rule classifications.
                    </p>
                    <div className="mt-3 overflow-auto rounded-lg border border-border/60">
                      <table className="w-full text-xs border-collapse">
                        <thead className="bg-muted/40 sticky top-0">
                          <tr>
                            <th className="text-left px-3 py-2 font-semibold text-foreground">Time</th>
                            <th className="text-left px-3 py-2 font-semibold text-foreground">Stored</th>
                            <th className="text-left px-3 py-2 font-semibold text-foreground">Rule</th>
                            <th className="text-left px-3 py-2 font-semibold text-foreground">ML</th>
                            <th className="text-left px-3 py-2 font-semibold text-foreground whitespace-nowrap">safe_prob</th>
                            <th className="text-left px-3 py-2 font-semibold text-foreground whitespace-nowrap">leak_prob</th>
                            <th className="text-left px-3 py-2 font-semibold text-foreground">ML action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {recentRecs.slice(-25).reverse().map((r, idx) => (
                            <tr key={idx} className="border-t border-border/50">
                              <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{String(r.recorded_at ?? '')}</td>
                              <td className="px-3 py-2 font-medium text-foreground whitespace-nowrap">{String(r.stored_classification ?? '')}</td>
                              <td className="px-3 py-2 text-foreground whitespace-nowrap">{String(r.rule_classification ?? '')}</td>
                              <td className="px-3 py-2 text-foreground whitespace-nowrap">{String(r.ml_classification ?? '')}</td>
                              <td className="px-3 py-2 tabular-nums">{String(r.safe_prob ?? '')}</td>
                              <td className="px-3 py-2 tabular-nums">{String(r.leak_prob ?? '')}</td>
                              <td className="px-3 py-2 text-foreground whitespace-nowrap">{String(r.ml_action ?? '')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="glass-card rounded-xl p-5">
              <h2 className="text-base font-semibold text-foreground">Notes</h2>
              <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2 text-sm text-muted-foreground">
                {report.notes.map((note, idx) => (
                  <li key={idx} className="rounded-lg border border-border/60 bg-background/60 px-3 py-2">
                    {note}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

