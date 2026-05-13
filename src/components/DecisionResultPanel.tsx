import { useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  LEAKAGE_REFERENCE_ROWS,
  SAFE_WATER_REFERENCE_ROWS,
  type LeakageSubclass,
  type ReadingLike,
  type SafeWaterSubclass,
  decisionBranch,
  resolveDecisionPresentation,
  sensorReadingToReadingLike,
} from '@/lib/decisionReference';
import { cn } from '@/lib/utils';
import type { SensorReading } from '@/lib/sensorData';
import { AlertTriangle, Droplets, Radio, ShieldCheck } from 'lucide-react';

function formatNum(v: unknown, digits = 3) {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(digits);
}

function decisionTitle(rec: ReadingLike) {
  const b = decisionBranch(rec);
  if (b === 'leak') return 'Leakage detected';
  if (b === 'safe') return 'Safe water';
  return 'Quality warning';
}

function sameSafeRow(a: SafeWaterSubclass, b: SafeWaterSubclass | null | undefined) {
  return !!b && a.waterClass === b.waterClass && a.waterType === b.waterType;
}

function sameLeakRow(a: LeakageSubclass, b: LeakageSubclass | null | undefined) {
  return (
    !!b &&
    a.waterDamageClass === b.waterDamageClass &&
    a.waterType === b.waterType &&
    a.sourceOfLeakage === b.sourceOfLeakage
  );
}

type Hero = {
  headline: string;
  qualityLabel: string;
  classLine: string;
  typeLine: string;
  explanation: string;
  usageHeading: string;
  usageBody: string;
  followUpHeading: string;
  followUpBody: string;
};

function buildHero(rec: ReadingLike, pres: ReturnType<typeof resolveDecisionPresentation>): Hero {
  if (pres.branch === 'safe' && pres.safe) {
    return {
      headline: decisionTitle(rec),
      qualityLabel: String(rec.quality_use?.label ?? 'Fit for intended safe use'),
      classLine: pres.safe.waterClass,
      typeLine: pres.safe.waterType,
      explanation: pres.safe.description,
      usageHeading: 'What this water can be used for',
      usageBody: pres.safe.safeUsageApplications,
      followUpHeading: 'Safety guidance',
      followUpBody: pres.safe.safetyNotes,
    };
  }
  if (pres.branch === 'leak' && pres.leak) {
    return {
      headline: decisionTitle(rec),
      qualityLabel: String(rec.quality_use?.label ?? 'Infrastructure / contamination risk'),
      classLine: `${pres.leak.waterDamageClass} · ${pres.leak.waterType}`,
      typeLine: pres.leak.sourceOfLeakage,
      explanation: `${pres.leak.whenLeakageUsuallyOccurs}. Severity: ${pres.leak.safetyLevel}.`,
      usageHeading: 'Can this water be used?',
      usageBody: pres.leak.canTheWaterBeUsed,
      followUpHeading: 'What you should do',
      followUpBody: pres.leak.recommendedUsage,
    };
  }
  return {
    headline: decisionTitle(rec),
    qualityLabel: String(rec.quality_use?.label ?? 'Review before use'),
    classLine: pres.safe ? `Conditional — ${pres.safe.waterClass}` : 'Conditional / caution',
    typeLine: pres.safe?.waterType ?? '—',
    explanation: pres.cautionDetail,
    usageHeading: 'Practical use (if verified)',
    usageBody: pres.safe?.safeUsageApplications ?? 'Retest chemistry and flow; follow local guidance before drinking.',
    followUpHeading: 'Safety guidance',
    followUpBody: pres.safe?.safetyNotes ?? 'Treat as non-potable until a lab clears the supply.',
  };
}

function branchStylesFor(branch: ReturnType<typeof decisionBranch>) {
  if (branch === 'leak') {
    return {
      ring: 'ring-water-danger/25',
      border: 'border-water-danger/45',
      gradient: 'from-water-danger/[0.12] via-background to-background',
      accent: 'text-water-danger',
      icon: AlertTriangle,
    };
  }
  if (branch === 'safe') {
    return {
      ring: 'ring-emerald-500/20',
      border: 'border-emerald-500/40',
      gradient: 'from-emerald-500/[0.10] via-sky-500/[0.06] to-background',
      accent: 'text-water-safe',
      icon: ShieldCheck,
    };
  }
  return {
    ring: 'ring-amber-500/25',
    border: 'border-water-warning/50',
    gradient: 'from-amber-500/[0.12] via-orange-500/[0.05] to-background',
    accent: 'text-water-warning',
    icon: Droplets,
  };
}

function OutcomeHero({
  rec,
  pres,
  badgeExtra,
}: {
  rec: ReadingLike;
  pres: ReturnType<typeof resolveDecisionPresentation>;
  badgeExtra?: string;
}) {
  const branch = decisionBranch(rec);
  const hero = buildHero(rec, pres);
  const branchStyles = branchStylesFor(branch);
  const BranchIcon = branchStyles.icon;

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border bg-gradient-to-br shadow-xl ring-1',
        branchStyles.border,
        branchStyles.ring,
        branchStyles.gradient
      )}
    >
      <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-sky-400/10 blur-3xl" />

      <div className="relative z-10 space-y-6 p-6 sm:p-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={cn(
                  'uppercase tracking-wide',
                  branch === 'leak' &&
                    'border-red-600/55 bg-red-600/12 text-red-900 dark:border-red-500/50 dark:bg-red-950/40 dark:text-red-100',
                  branch === 'safe' &&
                    'border-emerald-600/50 bg-emerald-600/12 text-emerald-950 dark:border-emerald-500/45 dark:bg-emerald-950/35 dark:text-emerald-50',
                  branch === 'caution' &&
                    'border-amber-600/50 bg-amber-500/12 text-amber-950 dark:border-amber-500/45 dark:bg-amber-950/35 dark:text-amber-50'
                )}
              >
                {branch === 'leak' ? 'Leakage' : branch === 'safe' ? 'Safe water' : 'Caution'}
              </Badge>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <BranchIcon className={cn('h-4 w-4', branchStyles.accent)} />
                {badgeExtra ?? 'Outcome'}
              </span>
            </div>
            <h2 className="text-balance text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-[2.35rem] md:leading-tight">
              {hero.headline}
            </h2>
            <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">{hero.qualityLabel}</p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-muted/60 bg-background/70 p-5 shadow-sm backdrop-blur-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Class</p>
            <p className="mt-1 text-lg font-semibold text-foreground">{hero.classLine}</p>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Type</p>
            <p className="mt-1 text-base font-medium text-foreground">{hero.typeLine}</p>
          </div>
          <div className="rounded-xl border border-muted/60 bg-background/70 p-5 shadow-sm backdrop-blur-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Explanation</p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{hero.explanation}</p>
          </div>
        </div>

        <div className="grid gap-4 border-t border-muted/50 pt-6 md:grid-cols-2">
          <div className="rounded-xl bg-muted/30 p-5 ring-1 ring-muted/40">
            <p className="text-sm font-semibold text-foreground">{hero.usageHeading}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{hero.usageBody}</p>
          </div>
          <div className="rounded-xl bg-muted/30 p-5 ring-1 ring-muted/40">
            <p className="text-sm font-semibold text-foreground">{hero.followUpHeading}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{hero.followUpBody}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

type Props = {
  /** Last Python `recent_recommendations` row (may lag live sensors). */
  reportRow: ReadingLike | null;
  liveReading?: SensorReading | null;
};

export default function DecisionResultPanel({ reportRow, liveReading }: Props) {
  const liveLike = useMemo(() => (liveReading ? sensorReadingToReadingLike(liveReading) : null), [liveReading]);
  const livePres = useMemo(() => (liveLike ? resolveDecisionPresentation(liveLike) : null), [liveLike]);
  const reportPres = useMemo(() => (reportRow ? resolveDecisionPresentation(reportRow) : null), [reportRow]);

  const tablePres = livePres ?? reportPres;
  const safeMatch =
    tablePres?.branch === 'safe' ? tablePres.safe : tablePres?.branch === 'caution' ? tablePres.safe : null;
  const leakMatch = tablePres?.branch === 'leak' ? tablePres.leak : null;

  if (!liveLike && !reportRow) {
    return null;
  }

  return (
    <div className="space-y-10">
      {liveLike && livePres ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Radio className="h-4 w-4 text-sky-600" />
            Live classification (updates every reading)
          </div>
          <p className="text-xs text-muted-foreground">
            Derived from current pH, turbidity, TDS, flow, and firmware rules — not from the last batch report alone.
          </p>
          <OutcomeHero rec={liveLike} pres={livePres} badgeExtra="Live sensors" />
        </div>
      ) : null}

      {reportRow && reportPres ? (
        <div className="space-y-2">
          {liveLike ? (
            <>
              <div className="border-t border-muted/60 pt-8" />
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                Last server analysis (Python report)
              </div>
              <p className="text-xs text-muted-foreground mb-2">
                Snapshot from the most recent `report.latest.json` / batch job. Updates after each successful analysis
                run.
              </p>
            </>
          ) : null}
          <OutcomeHero rec={reportRow} pres={reportPres} badgeExtra="Batch analysis" />
        </div>
      ) : null}

      <div className="space-y-6">
        <div>
          <h3 className="text-base font-semibold text-foreground">Project classes · Safe water</h3>
          <p className="mb-3 text-sm text-muted-foreground">
            Highlighted row follows the <span className="font-medium text-foreground">live</span> profile when a
            reading is present; otherwise the last report row.
          </p>
          <div className="rounded-xl border border-muted/70 bg-card/50 shadow-inner">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="min-w-[140px]">Water class</TableHead>
                  <TableHead className="min-w-[120px]">Type</TableHead>
                  <TableHead className="min-w-[200px]">Explanation</TableHead>
                  <TableHead className="min-w-[200px]">Safe usage</TableHead>
                  <TableHead className="min-w-[160px]">Safety notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {SAFE_WATER_REFERENCE_ROWS.map((row, i) => {
                  const hit = sameSafeRow(row, safeMatch);
                  return (
                    <TableRow
                      key={`safe-ref-${i}`}
                      className={cn(hit && 'bg-emerald-500/10 font-medium ring-1 ring-inset ring-emerald-500/35')}
                    >
                      <TableCell className="align-top text-foreground">{row.waterClass}</TableCell>
                      <TableCell className="align-top font-medium text-foreground">{row.waterType}</TableCell>
                      <TableCell className="align-top text-muted-foreground">{row.description}</TableCell>
                      <TableCell className="align-top text-muted-foreground">{row.safeUsageApplications}</TableCell>
                      <TableCell className="align-top text-muted-foreground">{row.safetyNotes}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>

        <div>
          <h3 className="text-base font-semibold text-foreground">Project classes · Leakage (water damage)</h3>
          <p className="mb-3 text-sm text-muted-foreground">
            Highlighted row follows the <span className="font-medium text-foreground">live</span> profile when
            applicable.
          </p>
          <div className="rounded-xl border border-muted/70 bg-card/50 shadow-inner">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="min-w-[100px]">Damage class</TableHead>
                  <TableHead className="min-w-[120px]">Water type</TableHead>
                  <TableHead className="min-w-[180px]">Source</TableHead>
                  <TableHead className="min-w-[180px]">When it usually occurs</TableHead>
                  <TableHead className="min-w-[140px]">Can be used?</TableHead>
                  <TableHead className="min-w-[180px]">Recommended usage</TableHead>
                  <TableHead className="min-w-[140px]">Status / severity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {LEAKAGE_REFERENCE_ROWS.map((row, i) => {
                  const hit = sameLeakRow(row, leakMatch);
                  return (
                    <TableRow
                      key={`leak-ref-${i}`}
                      className={cn(hit && 'bg-red-500/10 font-medium ring-1 ring-inset ring-red-500/35')}
                    >
                      <TableCell className="align-top text-foreground">{row.waterDamageClass}</TableCell>
                      <TableCell className="align-top font-medium text-foreground">{row.waterType}</TableCell>
                      <TableCell className="align-top text-muted-foreground">{row.sourceOfLeakage}</TableCell>
                      <TableCell className="align-top text-muted-foreground">{row.whenLeakageUsuallyOccurs}</TableCell>
                      <TableCell className="align-top text-muted-foreground">{row.canTheWaterBeUsed}</TableCell>
                      <TableCell className="align-top text-muted-foreground">{row.recommendedUsage}</TableCell>
                      <TableCell className="align-top text-water-danger">{row.safetyLevel}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {reportRow ? (
        <div className="grid grid-cols-2 gap-3 text-xs lg:grid-cols-4">
          <div className="rounded-lg border border-muted bg-background/50 p-3">
            <p className="text-muted-foreground">ML class (report)</p>
            <p className="font-semibold text-foreground">{String(reportRow.ml_classification ?? '—')}</p>
          </div>
          <div className="rounded-lg border border-muted bg-background/50 p-3">
            <p className="text-muted-foreground">Rule class (report)</p>
            <p className="font-semibold text-foreground">{String(reportRow.rule_classification ?? '—')}</p>
          </div>
          <div className="rounded-lg border border-muted bg-background/50 p-3">
            <p className="text-muted-foreground">Leak prob</p>
            <p className="font-semibold text-foreground">{formatNum(reportRow.leak_prob, 3)}</p>
          </div>
          <div className="rounded-lg border border-muted bg-background/50 p-3">
            <p className="text-muted-foreground">Safe prob</p>
            <p className="font-semibold text-foreground">{formatNum(reportRow.safe_prob, 3)}</p>
          </div>
        </div>
      ) : null}

      {liveLike ? (
        <div className="grid grid-cols-2 gap-3 text-xs lg:grid-cols-2">
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3">
            <p className="text-muted-foreground">Firmware class (live)</p>
            <p className="font-semibold text-foreground">{String(liveLike.rule_classification ?? '—')}</p>
          </div>
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3">
            <p className="text-muted-foreground">Live reading time</p>
            <p className="font-semibold text-foreground">
              {liveReading ? liveReading.timestamp.toLocaleTimeString() : '—'}
            </p>
          </div>
        </div>
      ) : null}

      {Array.isArray(reportRow?.quality_use?.why) && reportRow.quality_use.why.length ? (
        <ul className="text-sm text-muted-foreground list-disc space-y-1 pl-5">
          <li className="list-none -ml-5 font-medium text-foreground mb-1">Report reasoning</li>
          {reportRow.quality_use.why.slice(0, 6).map((w: string, i: number) => (
            <li key={`decision-why-${i}`}>{w}</li>
          ))}
        </ul>
      ) : null}

      {Array.isArray(liveLike?.quality_use?.why) && liveLike.quality_use.why.length ? (
        <ul className="text-sm text-muted-foreground list-disc space-y-1 pl-5">
          <li className="list-none -ml-5 font-medium text-foreground mb-1">Live reasoning</li>
          {liveLike.quality_use.why.slice(0, 6).map((w: string, i: number) => (
            <li key={`live-why-${i}`}>{w}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
