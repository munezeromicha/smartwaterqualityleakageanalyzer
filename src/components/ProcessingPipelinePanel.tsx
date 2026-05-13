import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { fetchLatestAnalysisReport, runLatestAnalysisOnBackend } from '@/integrations/backend/api';
import { Activity, BrainCircuit, BadgeCheck, LineChart } from 'lucide-react';
import { decisionBranch, humanizeModelName } from '@/lib/decisionReference';
import DecisionResultPanel from '@/components/DecisionResultPanel';
import { getNormalizedChartSeries, type SensorReading } from '@/lib/sensorData';

type PhaseKey = 'collecting' | 'training' | 'analysis' | 'decision';

export type ProcessingPipelinePanelProps = {
  liveReading?: SensorReading | null;
  liveConnected?: boolean;
};

type Phase = {
  key: PhaseKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

const PHASES: Phase[] = [
  { key: 'collecting', label: 'Collecting data', icon: Activity },
  { key: 'training', label: 'Training model', icon: BrainCircuit },
  { key: 'analysis', label: 'Analysis', icon: LineChart },
  { key: 'decision', label: 'Decision', icon: BadgeCheck },
];

/** Segment lengths for the manual pipeline (Run analysis now). */
function parsePipelineMs(key: string, fallback: number): number {
  try {
    const raw = import.meta.env[key as keyof ImportMetaEnv];
    if (raw == null || raw === '') return fallback;
    const n = Number.parseInt(String(raw), 10);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  } catch {
    return fallback;
  }
}

const LIVE_COLLECT_MS = parsePipelineMs('VITE_PIPELINE_COLLECT_MS', 10_000);
const LIVE_TRAIN_MS = parsePipelineMs('VITE_PIPELINE_TRAIN_MS', 6_000);
const LIVE_ANALYSIS_MS = parsePipelineMs('VITE_PIPELINE_ANALYSIS_MS', 12_000);
/** Duration of the Decision step in a manual run (results unlock when this segment completes). */
const LIVE_DECISION_DWELL_MS = parsePipelineMs('VITE_PIPELINE_DECISION_DWELL_MS', 5_000);
/** Manual “Run analysis now” uses the same segment lengths as the former live loop (env-tunable). */
const MANUAL_PHASE_DURATIONS_MS = [
  LIVE_COLLECT_MS,
  LIVE_TRAIN_MS,
  LIVE_ANALYSIS_MS,
  LIVE_DECISION_DWELL_MS,
] as const;
const MANUAL_CYCLE_TOTAL_MS = MANUAL_PHASE_DURATIONS_MS.reduce((a, b) => a + b, 0);

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function computeManualPhaseState(elapsedMs: number): { phaseIndex: number; within01: number } {
  const total = MANUAL_CYCLE_TOTAL_MS;
  if (elapsedMs >= total) {
    return { phaseIndex: PHASES.length - 1, within01: 1 };
  }
  let acc = 0;
  for (let i = 0; i < MANUAL_PHASE_DURATIONS_MS.length; i++) {
    const d = MANUAL_PHASE_DURATIONS_MS[i];
    if (elapsedMs < acc + d) {
      return { phaseIndex: i, within01: (elapsedMs - acc) / d };
    }
    acc += d;
  }
  return { phaseIndex: PHASES.length - 1, within01: 1 };
}

/** Staggered simulated buffer during manual run (no live). */
function metricPercentForPhase(phaseIndex: number, within01: number, metricIndex: number): number {
  const base = clamp(within01 * 100, 0, 100);
  const lag = metricIndex * 14;
  const span = 86;
  const t = clamp((base - lag) / span, 0, 1);
  return Math.round(t * 100);
}

function liveNormalizedPercents(live: SensorReading | null | undefined): number[] | null {
  if (!live) return null;
  const s = getNormalizedChartSeries(live);
  return [
    clamp(Math.round(s.pHScore), 0, 100),
    clamp(Math.round(s.turbidityClarity), 0, 100),
    s.tdsSafety === null ? 0 : clamp(Math.round(s.tdsSafety), 0, 100),
    clamp(Math.round(s.flowSafety), 0, 100),
  ];
}

/** During live collection: blend time-window fill with normalized scores so bars move even when chemistry scores are low. */
function liveCollectBarPercent(mi: number, withinCollect01: number, liveNorm: number[] | null): number {
  const harvest = clamp(withinCollect01 * 100, 0, 100);
  const norm = liveNorm?.[mi] ?? harvest;
  return Math.round(clamp(0.38 * harvest + 0.62 * norm, 0, 100));
}

function formatLiveClock(ts: Date) {
  try {
    return ts.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '—';
  }
}

type Recommendation = {
  sensor_id: string;
  recorded_at: string;
  flow_l_s: number;
  turbidity_ntu: number;
  tds_ppm: number;
  ph_value: number;
  rule_classification?: string;
  ml_classification?: string;
  leak_pred?: boolean;
  safe_pred?: boolean;
  leak_prob?: number;
  safe_prob?: number;
  quality_use?: { use: string; label: string; why: string[] };
};

function decisionColor(rec: Recommendation) {
  const b = decisionBranch(rec);
  if (b === 'leak') return 'border-water-danger/40 bg-water-danger/5';
  if (b === 'safe') return 'border-water-safe/40 bg-water-safe/5';
  return 'border-water-warning/40 bg-water-warning/5';
}

function formatNum(v: unknown, digits = 3) {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(digits);
}

function ProgressWithPercent({ value, className }: { value: number; className?: string }) {
  const pct = clamp(Math.round(value), 0, 100);
  return (
    <div className="space-y-1">
      <div className="flex justify-end">
        <span className="text-xs font-medium tabular-nums text-muted-foreground">{pct}%</span>
      </div>
      <Progress value={pct} className={className} />
    </div>
  );
}

const TRAINING_MODELS_COPY =
  'Safe-water target: Random Forest vs Logistic Regression (best F1 wins). Leak target: same pair. Pipelines use median imputation, scaling, and one-hot sensor id.';
const ANALYSIS_TOOL_COPY =
  'Python 3 + pandas (data prep) + scikit-learn (train/infer, confusion matrix, classification reports) + rule table fusion with probability thresholds.';

export default function ProcessingPipelinePanel({
  liveReading = null,
  liveConnected = false,
}: ProcessingPipelinePanelProps) {
  const [manualRunning, setManualRunning] = useState(false);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [withinPhase01, setWithinPhase01] = useState(0);
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualStartedAt, setManualStartedAt] = useState<number | null>(null);

  const collectingSnapshotRef = useRef<number[]>([0, 0, 0, 0]);
  const manualAnalysisTriggeredRef = useRef(false);

  const globalPercent = useMemo(() => {
    const g = ((phaseIndex + withinPhase01) / PHASES.length) * 100;
    return clamp(Math.round(g), 0, 100);
  }, [phaseIndex, withinPhase01]);

  const decisionStepPercent = useMemo(() => {
    if (manualRunning) {
      if (phaseIndex < 3) return 0;
      return clamp(Math.round(withinPhase01 * 100), 0, 100);
    }
    if (phaseIndex === 3 && withinPhase01 >= 1) return 100;
    return 0;
  }, [manualRunning, phaseIndex, withinPhase01]);

  const currentPhase = PHASES[phaseIndex] ?? PHASES[0];
  const phaseProgressPercent = Math.round(clamp(withinPhase01 * 100, 0, 100));

  const latestDecision = useMemo(() => {
    const decision = report?.decision_logic as { recent_recommendations?: unknown } | undefined;
    const recs = decision?.recent_recommendations;
    if (!Array.isArray(recs) || recs.length === 0) return null;
    return recs[recs.length - 1] as Recommendation;
  }, [report]);

  /** True when the decision-phase bar has reached 100% (time-based); outcome card is shown then. */
  const outcomeUnlocked = decisionStepPercent >= 100;

  const breadcrumbActiveIndex = manualRunning || report ? phaseIndex : -1;

  const modelSelection = useMemo(() => {
    const dl = report?.decision_logic as { model_selection?: Record<string, { model?: string }> } | undefined;
    return dl?.model_selection ?? null;
  }, [report]);

  const trainingModelsLine = useMemo(() => {
    if (modelSelection?.safe_water?.model && modelSelection?.leak_detected?.model) {
      return `Selected models — Safe water: ${humanizeModelName(modelSelection.safe_water.model)}. Leak: ${humanizeModelName(modelSelection.leak_detected.model)}.`;
    }
    return TRAINING_MODELS_COPY;
  }, [modelSelection]);

  const livePercents = useMemo(() => liveNormalizedPercents(liveReading), [liveReading]);

  const METRICS = useMemo(
    () => [
      { key: 'pH' as const, label: 'pH', value: (r: Recommendation | null) => (r ? r.ph_value : null), unit: 'pH' },
      {
        key: 'turbidity' as const,
        label: 'Turbidity',
        value: (r: Recommendation | null) => (r ? r.turbidity_ntu : null),
        unit: 'NTU',
      },
      { key: 'tds' as const, label: 'TDS', value: (r: Recommendation | null) => (r ? r.tds_ppm : null), unit: 'ppm' },
      { key: 'flow' as const, label: 'Flow', value: (r: Recommendation | null) => (r ? r.flow_l_s : null), unit: 'L/s' },
    ],
    []
  );

  function rawFromLive(live: SensorReading | null, key: (typeof METRICS)[number]['key']): number | null {
    if (!live) return null;
    if (key === 'pH') return live.pH;
    if (key === 'turbidity') return live.turbidityNTU;
    if (key === 'tds') return live.tdsPPM;
    return live.flowLS;
  }

  const metricCount = METRICS.length;

  const pollReport = useCallback(async () => {
    const r = await fetchLatestAnalysisReport();
    if (r) setReport(r);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      const r = await fetchLatestAnalysisReport();
      if (!cancelled) setReport(r);
    };
    void tick();
    const handle = window.setInterval(() => void tick(), 8000);
    return () => {
      cancelled = true;
      window.clearInterval(handle);
    };
  }, []);

  // Report-only UX: idle with a report → show pipeline as finished on Decision.
  useEffect(() => {
    if (manualRunning) return;
    if (report) {
      setPhaseIndex(PHASES.length - 1);
      setWithinPhase01(1);
    }
  }, [report, manualRunning]);

  // Fire backend analysis once when the manual timeline reaches Analysis.
  useEffect(() => {
    if (!manualRunning || phaseIndex !== 2) return;
    if (manualAnalysisTriggeredRef.current) return;
    manualAnalysisTriggeredRef.current = true;

    void (async () => {
      setError(null);
      try {
        await runLatestAnalysisOnBackend();
        const pollUntil = Date.now() + 25_000;
        while (Date.now() < pollUntil) {
          const r = await fetchLatestAnalysisReport();
          if (r) {
            setReport(r);
            break;
          }
          await new Promise((r2) => setTimeout(r2, 700));
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Analysis request failed.');
      }
    })();
  }, [manualRunning, phaseIndex]);

  // Snapshot per-sensor bars at end of collection (manual run).
  useEffect(() => {
    if (!manualRunning) return;
    if (phaseIndex !== 0) return;
    const live = liveNormalizedPercents(liveReading);
    collectingSnapshotRef.current = Array.from({ length: metricCount }, (_, mi) => {
      if (live) return liveCollectBarPercent(mi, withinPhase01, live);
      return metricPercentForPhase(0, withinPhase01, mi);
    });
  }, [manualRunning, phaseIndex, withinPhase01, metricCount, liveReading]);

  // Manual run timeline (single pass; no auto-restart).
  useEffect(() => {
    if (!manualRunning || !manualStartedAt) return;
    const loop = () => {
      const elapsed = Date.now() - manualStartedAt;
      if (elapsed >= MANUAL_CYCLE_TOTAL_MS) {
        setManualRunning(false);
        setManualStartedAt(null);
        setPhaseIndex(PHASES.length - 1);
        setWithinPhase01(1);
        void pollReport();
        return;
      }
      const { phaseIndex: pi, within01 } = computeManualPhaseState(elapsed);
      setPhaseIndex(pi);
      setWithinPhase01(within01);
    };
    loop();
    const id = window.setInterval(loop, 50);
    return () => window.clearInterval(id);
  }, [manualRunning, manualStartedAt, pollReport]);

  const runManual = () => {
    setError(null);
    manualAnalysisTriggeredRef.current = false;
    collectingSnapshotRef.current = Array(metricCount).fill(0);
    setManualRunning(true);
    setManualStartedAt(Date.now());
    setPhaseIndex(0);
    setWithinPhase01(0);
  };

  const showElapsed = manualStartedAt;

  const showDecisionShell = manualRunning || outcomeUnlocked || latestDecision !== null;

  return (
    <div className="glass-card rounded-xl p-5 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-foreground">Real-time Processing Pipeline</h3>
          <p className="text-sm text-muted-foreground">
            Click <span className="font-semibold text-foreground">Run analysis now</span> to run one pass:{' '}
            <span className="font-semibold text-foreground">Collecting</span>{' '}
            <span className="font-mono text-xs">({LIVE_COLLECT_MS / 1000}s)</span> (uses live USB/backend readings when
            connected), then <span className="font-semibold text-foreground">Training</span>,{' '}
            <span className="font-semibold text-foreground">Analysis</span> (server Python during the analysis window),
            then <span className="font-semibold text-foreground">Decision</span>{' '}
            <span className="font-mono text-xs">({LIVE_DECISION_DWELL_MS / 1000}s)</span>. The pipeline does{' '}
            <span className="font-semibold text-foreground">not</span> restart automatically — run again when you want
            another cycle. Tune step lengths with{' '}
            <span className="font-mono text-[11px]">VITE_PIPELINE_COLLECT_MS</span>,{' '}
            <span className="font-mono text-[11px]">VITE_PIPELINE_TRAIN_MS</span>,{' '}
            <span className="font-mono text-[11px]">VITE_PIPELINE_ANALYSIS_MS</span>,{' '}
            <span className="font-mono text-[11px]">VITE_PIPELINE_DECISION_DWELL_MS</span> in{' '}
            <span className="font-mono text-[11px]">.env</span>. Decision results unlock only after the decision progress
            bar reaches 100%.
          </p>
          {error && <p className="text-sm text-water-danger mt-2">{error}</p>}
        </div>
        <Button onClick={runManual} disabled={manualRunning}>
          {manualRunning ? 'Processing…' : 'Run analysis now'}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-1 gap-y-1 text-xs text-muted-foreground">
        {PHASES.map((p, i) => (
          <span key={p.key} className="inline-flex items-center gap-1">
            <span
              className={
                i === breadcrumbActiveIndex
                  ? 'font-semibold text-primary'
                  : breadcrumbActiveIndex >= 0 && i < breadcrumbActiveIndex
                    ? 'text-foreground/80'
                    : 'text-muted-foreground'
              }
            >
              {p.label}
            </span>
            {i < PHASES.length - 1 ? <span className="text-muted-foreground/60 px-0.5">→</span> : null}
          </span>
        ))}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium text-foreground">
            {manualRunning ? (
              <>
                Step {phaseIndex + 1}/{PHASES.length}: {currentPhase.label}
              </>
            ) : report ? (
              <>
                Step {phaseIndex + 1}/{PHASES.length}: {currentPhase.label}
              </>
            ) : (
              <>Click Run analysis now to start the pipeline (connect USB or backend for live readings during collect).</>
            )}
          </span>
          <span className="text-sm tabular-nums text-muted-foreground">
            Overall <span className="font-semibold text-foreground">{globalPercent}%</span>
            {manualRunning ? (
              <span className="ml-2">
                · Phase <span className="font-semibold text-foreground">{phaseProgressPercent}%</span>
              </span>
            ) : report ? (
              <span className="ml-2 text-water-safe">Complete</span>
            ) : null}
          </span>
        </div>
        <ProgressWithPercent value={manualRunning ? globalPercent : report ? 100 : 0} />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Latest report:{' '}
            {String(
              report && typeof report === 'object' && 'generated_at_utc' in report
                ? (report as Record<string, unknown>).generated_at_utc ?? '—'
                : '—'
            )}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            {showElapsed ? `Elapsed: ${Math.floor((Date.now() - showElapsed) / 1000)}s` : 'Elapsed: —'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-lg border border-muted/60 bg-muted/20 px-3 py-2 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">Training model</span>
            <span className="tabular-nums text-muted-foreground">
              {phaseIndex < 1 ? (
                'Waiting…'
              ) : phaseIndex === 1 ? (
                <span>{metricPercentForPhase(1, withinPhase01, 2)}%</span>
              ) : (
                <span className="text-water-safe">Done</span>
              )}
            </span>
          </div>
          <ProgressWithPercent
            value={phaseIndex < 1 ? 0 : phaseIndex > 1 ? 100 : metricPercentForPhase(1, withinPhase01, 2)}
          />
          <p className="text-[11px] leading-snug text-muted-foreground mt-1">{trainingModelsLine}</p>
        </div>
        <div className="rounded-lg border border-muted/60 bg-muted/20 px-3 py-2 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">Analysis</span>
            <span className="tabular-nums text-muted-foreground">
              {phaseIndex < 2 ? (
                'Waiting…'
              ) : phaseIndex === 2 ? (
                <span>{metricPercentForPhase(2, withinPhase01, 1)}%</span>
              ) : (
                <span className="text-water-safe">Done</span>
              )}
            </span>
          </div>
          <ProgressWithPercent
            value={phaseIndex < 2 ? 0 : phaseIndex > 2 ? 100 : metricPercentForPhase(2, withinPhase01, 1)}
          />
          <p className="text-[11px] leading-snug text-muted-foreground mt-1">{ANALYSIS_TOOL_COPY}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {METRICS.map((m, mi) => {
          const rawLive = rawFromLive(liveReading, m.key);
          const fromReport = m.value(latestDecision);
          const val =
            rawLive !== null && Number.isFinite(rawLive)
              ? rawLive
              : fromReport !== null && Number.isFinite(fromReport)
                ? fromReport
                : null;

          const frozen = collectingSnapshotRef.current[mi] ?? 0;
          const liveN = livePercents;

          let barPct = 0;
          if (manualRunning) {
            if (phaseIndex === 0) {
              barPct = liveN ? liveCollectBarPercent(mi, withinPhase01, liveN) : metricPercentForPhase(0, withinPhase01, mi);
            } else {
              barPct = frozen;
            }
          } else if (liveReading && !manualRunning) {
            barPct = liveCollectBarPercent(mi, 1, liveN);
          } else if (report) {
            barPct = 100;
          }

          const stepLabel = manualRunning
            ? phaseIndex === 0
              ? 'Collecting data'
              : phaseIndex === 1
                ? 'Training model'
                : phaseIndex === 2
                  ? 'Analysis'
                  : 'Decision'
            : liveReading
              ? liveConnected
                ? 'Live stream'
                : 'Live data'
              : !report
                ? 'Idle'
                : 'Decision';

          const Icon =
            manualRunning ? (PHASES[phaseIndex]?.icon ?? Activity) : liveReading ? Activity : currentPhase.icon;

          const collectionNote =
            manualRunning && phaseIndex === 0
              ? liveN
                ? `Collecting (manual): live blend ${barPct}%`
                : `Collecting (manual): simulated ${barPct}%`
              : manualRunning && phaseIndex > 0
                ? `Collection snapshot · ${frozen}%`
                : liveReading
                ? `Live · ${formatLiveClock(liveReading.timestamp)} · ${barPct}%`
                : !report
                  ? 'Awaiting data'
                  : `Report snapshot · connect for live readings during the next run`;

          return (
            <div key={m.key} className="glass-card rounded-xl p-4 border border-muted/50 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">Sensor</p>
                  <p className="text-base font-semibold text-foreground">{m.label}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Reading:{' '}
                    <span className="font-semibold text-foreground">
                      {val === null ? '—' : formatNum(val, m.key === 'tds' ? 0 : m.key === 'pH' ? 2 : 3)}
                    </span>{' '}
                    {m.unit}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs border ${
                    manualRunning || liveReading
                      ? 'bg-primary/10 text-foreground border-primary/30'
                      : 'bg-muted/60 text-foreground border-muted'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {stepLabel}
                </span>
              </div>

              <ProgressWithPercent value={barPct} />
              <p className="text-xs text-muted-foreground">{collectionNote}</p>
            </div>
          );
        })}
      </div>

      {showDecisionShell ? (
        <div
          className={`rounded-xl border p-5 sm:p-6 space-y-6 ${
            latestDecision ? decisionColor(latestDecision) : 'border-sky-500/30 bg-sky-500/[0.04]'
          }`}
        >
          <div className="space-y-3">
            <div>
              <h4 className="text-lg font-semibold text-foreground">Decision</h4>
              <p className="text-sm text-muted-foreground">
                The decision step has its own progress bar. Class, type, and guidance appear only after that bar
                reaches 100%. The report block reflects the Python batch from the analysis phase; live sensors update the
                live block when connected.
              </p>
            </div>
            <div className="space-y-1 max-w-md">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Decision step</span>
                <span className="font-medium tabular-nums text-foreground">{decisionStepPercent}%</span>
              </div>
              <ProgressWithPercent value={decisionStepPercent} />
            </div>
          </div>

          {outcomeUnlocked ? (
            latestDecision || liveReading ? (
              <DecisionResultPanel reportRow={latestDecision} liveReading={liveReading} />
            ) : (
              <div className="rounded-lg border border-muted bg-muted/20 p-4 text-sm text-muted-foreground">
                Decision phase finished, but there is no analysis row yet and no live sensor reading. Check that the
                backend returned a report (no 404) and that sensors are connected during collection.
              </div>
            )
          ) : (
            <div className="rounded-lg border border-dashed border-muted-foreground/35 bg-muted/15 p-4 text-sm text-muted-foreground">
              Results are locked until the decision progress bar reaches 100%. Continue the run — training and analysis
              still run on a timer after collection.
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg bg-muted/30 border border-muted p-4 text-sm text-muted-foreground">
          Click <span className="font-medium text-foreground">Run analysis now</span> to start the pipeline, or load a
          saved report from the server. Decision output appears only after the decision step completes.
        </div>
      )}
    </div>
  );
}
