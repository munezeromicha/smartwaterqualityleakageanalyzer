import { useMemo } from 'react';
import {
  SensorReading,
  getSensorClassificationSummary,
  getSensorCorrelationSummary,
  type SensorClassLabel,
} from '@/lib/sensorData';
import { Activity, Droplets, Gauge, GitBranch, Layers, ShieldCheck, Waves } from 'lucide-react';

type Props = {
  data: SensorReading[];
};

const labelText: Record<SensorClassLabel, string> = {
  SAFE_WATER: 'Safe water',
  BAD_WATER: 'Bad water',
  LEAK_DETECTED: 'Leak detected',
  CRITICAL_CONDITION: 'Critical condition',
};

/** Same Pearson r as in sensorData.ts — shown on each card for transparency */
const PEARSON_FORMULA =
  'r = Σᵢ (xᵢ − x̄)(yᵢ − ȳ) / √[ Σᵢ (xᵢ − x̄)² · Σᵢ (yᵢ − ȳ)² ]';

function formatCorrelation(value: number): string {
  return value.toFixed(2);
}

function correlationStrength(value: number): { label: string; className: string } {
  const magnitude = Math.abs(value);
  if (magnitude >= 0.7) return { label: 'Strong', className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' };
  if (magnitude >= 0.4) return { label: 'Moderate', className: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30' };
  if (magnitude >= 0.2) return { label: 'Weak', className: 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/30' };
  return { label: 'Very weak', className: 'bg-muted text-muted-foreground border-border' };
}

type CorrelationCard = {
  key: string;
  title: string;
  subtitle: string;
  value: number;
  icon: typeof Activity;
  accent: string;
  /** Plain English: what this number is trying to tell you */
  plainEnglish: string;
  /** Short concrete example (numbers are illustrative) */
  example: string;
};

export default function SensorInsights({ data }: Props) {
  const correlation = useMemo(() => getSensorCorrelationSummary(data), [data]);
  const classification = useMemo(() => getSensorClassificationSummary(data), [data]);

  const correlationCards: CorrelationCard[] = useMemo(
    () => [
      {
        key: 'pH-turb',
        title: 'pH vs Turbidity',
        subtitle: 'How acidity moves with cloudiness',
        value: correlation.pHVsTurbidity,
        icon: Droplets,
        accent: 'from-blue-500/20 to-cyan-500/10',
        plainEnglish:
          'We look at your recent readings one by one. If pH and turbidity usually move in the same direction, r is positive. If one tends to go up when the other goes down, r is negative. If they do not follow each other, r is close to zero.',
        example:
          'Example: over a few minutes pH drifts from 7.1 to 6.9 while turbidity rises from 1 NTU to 4 NTU in step—those points often give a negative or positive r depending on the pattern. r near 0 means “cloudiness changed but pH did not really follow,” like a dirty streak that did not swing chemistry yet.',
      },
      {
        key: 'pH-tds',
        title: 'pH vs TDS',
        subtitle: 'How acidity moves with dissolved salts',
        value: correlation.pHVsTDS,
        icon: Layers,
        accent: 'from-violet-500/20 to-blue-500/10',
        plainEnglish:
          'Same idea: do saltier readings line up with more acidic or more alkaline readings in time? That can hint at mineral loads or treatment effects. It is not a proof of cause—only “these two traces walked together lately.”',
        example:
          'Example: TDS creeps from 200 ppm to 450 ppm while pH stays between 7.0 and 7.2—you will often see a weak r because pH barely moved. If TDS jumps and pH swings hard in the same minutes, r can get stronger.',
      },
      {
        key: 'turb-tds',
        title: 'Turbidity vs TDS',
        subtitle: 'Cloudy water vs dissolved stuff',
        value: correlation.turbidityVsTDS,
        icon: Waves,
        accent: 'from-teal-500/20 to-emerald-500/10',
        plainEnglish:
          'Turbidity is “stuff floating in the water that blocks light.” TDS is “stuff dissolved into the water.” They are related in real life sometimes, but many plants see them move on different tracks, so a weak r is common and not automatically an error.',
        example:
          'Example: a sand burst makes turbidity spike to 12 NTU while TDS only moves from 220 to 240 ppm—turbidity changed a lot, TDS a little, so r may stay small. The opposite can happen if salts dissolve without visible cloudiness.',
      },
      {
        key: 'flow-turb',
        title: 'Flow vs Turbidity',
        subtitle: 'How flow moves with cloudiness',
        value: correlation.flowVsTurbidity,
        icon: Gauge,
        accent: 'from-orange-500/20 to-amber-500/10',
        plainEnglish:
          'We check whether “more liters per second” shows up at the same moments as “murkier water.” Useful when you suspect a leak stirring sediment, a valve change, or a cross-connection. If flow and turbidity do not line up in time, r drifts toward zero.',
        example:
          'Example: flow jumps from 0.02 L/s to 0.09 L/s but turbidity stays around 2 NTU the whole window—r will be weak because one line moved and the other barely did.',
      },
      {
        key: 'flow-tds',
        title: 'Flow vs TDS',
        subtitle: 'How flow moves with dissolved solids',
        value: correlation.flowVsTDS,
        icon: GitBranch,
        accent: 'from-rose-500/20 to-orange-500/10',
        plainEnglish:
          'Same pairing idea for flow and TDS. Strong dilution or a sudden chemical slug can create a pattern; steady mains water often keeps TDS flat even when flow changes, so do not expect a big r every day.',
        example:
          'Example: overnight flow is low and TDS is stable at 300 ppm; morning demand raises flow but TDS still reads 295–305 ppm—r near zero is normal here.',
      },
    ],
    [correlation],
  );

  const recentN = correlation.sampleSize;
  const dist = classification.distribution;
  const totalClass = Math.max(1, Object.values(dist).reduce((a, b) => a + b, 0));
  const safePct = Math.round((dist.SAFE_WATER / totalClass) * 100);
  const leakPct = Math.round((dist.LEAK_DETECTED / totalClass) * 100);

  if (data.length < 3) {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-card via-card to-primary/5 p-6 shadow-sm">
        <div className="absolute -right-16 -top-16 h-40 w-40 rounded-full bg-primary/10 blur-3xl" aria-hidden />
        <h3 className="relative text-lg font-semibold tracking-tight text-foreground">Classification & Correlation</h3>
        <p className="relative mt-2 text-sm text-muted-foreground">
          Need at least <strong>3</strong> readings in the window to compute Pearson r and a stable class distribution (we use up to the last <strong>120</strong> points).
        </p>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-card via-card to-primary/[0.07] shadow-md">
      <div className="absolute -right-24 -top-24 h-56 w-56 rounded-full bg-primary/10 blur-3xl pointer-events-none" aria-hidden />
      <div className="absolute -bottom-20 -left-20 h-48 w-48 rounded-full bg-cyan-500/5 blur-3xl pointer-events-none" aria-hidden />

      <div className="relative p-6 md:p-8">
        <div className="flex flex-col gap-1 border-b border-border/50 pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-primary/80">Analytics</p>
            <h3 className="text-xl font-semibold tracking-tight text-foreground md:text-2xl">Classification & Correlation</h3>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              we ask, “When sensor A went up or down lately, did sensor B usually do the same, the opposite, or something unrelated?” We use your last{' '}
              <strong>{recentN}</strong> readings, matched in time order. The score <em>r</em> is between <strong>−1</strong> and <strong>+1</strong>: roughly{' '}
              <strong>+1</strong> same dance, <strong>−1</strong> opposite dance, <strong>0</strong> no steady dance together.
            </p>
          </div>
        </div>

        {/* KPI strip */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border/60 bg-background/60 px-4 py-3 backdrop-blur-sm">
            <p className="text-xs font-medium text-muted-foreground">Latest class</p>
            <p className="mt-1 text-lg font-semibold text-foreground">{labelText[classification.latest]}</p>
          </div>
          <div className="rounded-xl border border-border/60 bg-background/60 px-4 py-3 backdrop-blur-sm">
            <p className="text-xs font-medium text-muted-foreground">Risk index</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
              {classification.riskIndex}
              <span className="text-sm font-normal text-muted-foreground">/100</span>
            </p>
          </div>
          <div className="rounded-xl border border-border/60 bg-background/60 px-4 py-3 backdrop-blur-sm">
            <p className="text-xs font-medium text-muted-foreground">Samples used</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{correlation.sampleSize}</p>
          </div>
        </div>

        {/* Correlations */}
        <div className="mt-8">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" aria-hidden />
            <h4 className="text-base font-semibold text-foreground">Sensor correlations (Pearson r)</h4>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Each card uses the same math on aligned pairs (reading #1 with reading #1, and so on). The formula is the standard Pearson correlation coefficient <em>r</em>.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {correlationCards.map(card => {
              const strength = correlationStrength(card.value);
              const Icon = card.icon;
              return (
                <div
                  key={card.key}
                  className={`group relative overflow-hidden rounded-xl border border-border/60 bg-gradient-to-br ${card.accent} to-background/80 p-4 shadow-sm transition-shadow hover:shadow-md`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-background/80 text-primary shadow-sm ring-1 ring-border/50">
                        <Icon className="h-5 w-5" aria-hidden />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground">{card.title}</p>
                        <p className="text-xs text-muted-foreground">{card.subtitle}</p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${strength.className}`}
                    >
                      {strength.label}
                    </span>
                  </div>

                  <p className="mt-3 font-mono text-[11px] leading-relaxed text-muted-foreground break-all sm:text-xs">
                    {PEARSON_FORMULA}
                  </p>

                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-2xl font-bold tabular-nums tracking-tight text-foreground">r = {formatCorrelation(card.value)}</span>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-foreground">{card.plainEnglish}</p>
                  <p className="mt-2 rounded-lg border border-border/40 bg-background/60 p-3 text-sm leading-relaxed text-muted-foreground">
                    <span className="font-medium text-foreground">Example: </span>
                    {card.example}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Class distribution — primary: Safe water & Leak detected */}
        <div className="mt-10">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden />
            <h4 className="text-base font-semibold text-foreground">Class distribution (last {recentN} readings)</h4>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Think of two simple questions for every reading: (1) Is the water chemistry in range? (2) Is flow pointing to a leak?{' '}
            <strong>Safe water</strong> means both answers are good. <strong>Leak detected</strong> means flow says leak but chemistry still looks fine. The other names are the rest of the truth table so nothing is hidden.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="relative overflow-hidden rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-background to-background p-5 ring-1 ring-emerald-500/10">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">{labelText.SAFE_WATER}</p>
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  Primary
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Plain English: pH, turbidity, and TDS are all inside the safe bands, and flow is not flagging a leak for that same snapshot.
              </p>
              <p className="mt-3 text-3xl font-bold tabular-nums text-foreground">{dist.SAFE_WATER}</p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full max-w-full rounded-full bg-emerald-500/70 transition-all" style={{ width: `${safePct}%` }} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{safePct}% of window</p>

              <div className="mt-4 border-t border-emerald-500/20 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900/80 dark:text-emerald-200/90">
                  When you are not in “{labelText.SAFE_WATER}”, these other classes can appear
                </p>
                <ul className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">
                  <li>
                    <span className="font-medium text-foreground">{labelText.BAD_WATER}</span> — The water failed a chemistry rule (for example pH too low, turbidity too high, or TDS too high), but flow still looks like normal use.{' '}
                    <span className="block pt-1 text-xs">Example: pH 6.2 with flow 0.02 L/s. You care about treatment or source contamination, not a burst pipe.</span>
                  </li>
                  <li>
                    <span className="font-medium text-foreground">{labelText.LEAK_DETECTED}</span> — Flow crossed the leak threshold while chemistry still passed.{' '}
                    <span className="block pt-1 text-xs">Example: flow 0.08 L/s but pH 7.1, turbidity 2 NTU, TDS 280 ppm. You care about plumbing loss even if the water still “looks fine” on chemistry.</span>
                  </li>
                  <li>
                    <span className="font-medium text-foreground">{labelText.CRITICAL_CONDITION}</span> — Both problems at once: bad chemistry and leak-style flow in the same reading.{' '}
                    <span className="block pt-1 text-xs">Example: high flow plus pH out of range. Treat as urgent: people risk and pipe risk together.</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-xl border border-orange-500/30 bg-gradient-to-br from-orange-500/10 via-background to-background p-5 ring-1 ring-orange-500/10">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">{labelText.LEAK_DETECTED}</p>
                <span className="rounded-full bg-orange-500/20 px-2 py-0.5 text-xs font-medium text-orange-900 dark:text-orange-200">
                  Primary
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Plain English: the meter thinks water is being lost or pushed too fast (flow above the leak line), but pH, turbidity, and TDS still look acceptable—so the dashboard separates “leak alarm” from “dirty water alarm.”
              </p>
              <p className="mt-3 text-3xl font-bold tabular-nums text-foreground">{dist.LEAK_DETECTED}</p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full max-w-full rounded-full bg-orange-500/70 transition-all" style={{ width: `${leakPct}%` }} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{leakPct}% of window</p>

              <div className="mt-4 border-t border-orange-500/20 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-orange-950/80 dark:text-orange-100/90">
                  Compared with “{labelText.LEAK_DETECTED}”, the other classes mean this
                </p>
                <ul className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">
                  <li>
                    <span className="font-medium text-foreground">{labelText.SAFE_WATER}</span> — No leak signal and chemistry is fine.{' '}
                    <span className="block pt-1 text-xs">Example: flow 0.02 L/s, pH 7.2, turbidity 1.5 NTU, TDS 250 ppm. Normal shift.</span>
                  </li>
                  <li>
                    <span className="font-medium text-foreground">{labelText.BAD_WATER}</span> — Chemistry failed but flow did not cross the leak line.{' '}
                    <span className="block pt-1 text-xs">Example: pH 9.1 with flow 0.03 L/s. Fix water quality; do not assume a big leak from flow alone.</span>
                  </li>
                  <li>
                    <span className="font-medium text-foreground">{labelText.CRITICAL_CONDITION}</span> — Leak-style flow <em>and</em> bad chemistry together—worse than leak-only because people safety and infrastructure are both stressed.{' '}
                    <span className="block pt-1 text-xs">Example: flow 0.10 L/s plus turbidity 9 NTU. Respond as top priority.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
