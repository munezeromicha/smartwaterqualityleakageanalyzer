import { useMemo } from 'react';
import {
  SensorReading,
  getSensorClassificationSummary,
  getSensorCorrelationSummary,
} from '@/lib/sensorData';

type Props = {
  data: SensorReading[];
};

const labelText = {
  SAFE_WATER: 'Safe water',
  BAD_WATER: 'Bad water',
  LEAK_DETECTED: 'Leak detected',
  CRITICAL_CONDITION: 'Critical condition',
} as const;

function formatCorrelation(value: number): string {
  return value.toFixed(2);
}

function correlationStrength(value: number): string {
  const magnitude = Math.abs(value);

  if (magnitude >= 0.7) return 'strong';
  if (magnitude >= 0.4) return 'moderate';
  if (magnitude >= 0.2) return 'weak';
  return 'very weak';
}

export default function SensorInsights({ data }: Props) {
  const correlation = useMemo(() => getSensorCorrelationSummary(data), [data]);
  const classification = useMemo(() => getSensorClassificationSummary(data), [data]);

  if (data.length < 3) {
    return (
      <div className="glass-card rounded-xl p-5">
        <h3 className="text-lg font-semibold text-foreground mb-2">Classification & Correlation</h3>
        <p className="text-sm text-muted-foreground">
          Need at least 3 readings to compute correlation and robust class distribution.
        </p>
      </div>
    );
  }

  return (
    <div className="glass-card rounded-xl p-5">
      <h3 className="text-lg font-semibold text-foreground mb-3">Classification & Correlation</h3>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted-foreground">Latest Class</p>
          <p className="text-sm font-semibold text-foreground mt-1">{labelText[classification.latest]}</p>
        </div>
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted-foreground">Risk Index</p>
          <p className="text-sm font-semibold text-foreground mt-1">{classification.riskIndex}/100</p>
        </div>
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted-foreground">Samples Used</p>
          <p className="text-sm font-semibold text-foreground mt-1">{correlation.sampleSize}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted-foreground">pH vs Turbidity</p>
          <p className="text-sm font-semibold text-foreground mt-1">
            {formatCorrelation(correlation.pHVsTurbidity)} ({correlationStrength(correlation.pHVsTurbidity)})
          </p>
        </div>
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted-foreground">pH vs TDS</p>
          <p className="text-sm font-semibold text-foreground mt-1">
            {formatCorrelation(correlation.pHVsTDS)} ({correlationStrength(correlation.pHVsTDS)})
          </p>
        </div>
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted-foreground">Turbidity vs TDS</p>
          <p className="text-sm font-semibold text-foreground mt-1">
            {formatCorrelation(correlation.turbidityVsTDS)} ({correlationStrength(correlation.turbidityVsTDS)})
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted-foreground">Flow vs Turbidity</p>
          <p className="text-sm font-semibold text-foreground mt-1">
            {formatCorrelation(correlation.flowVsTurbidity)} ({correlationStrength(correlation.flowVsTurbidity)})
          </p>
        </div>
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted-foreground">Flow vs TDS</p>
          <p className="text-sm font-semibold text-foreground mt-1">
            {formatCorrelation(correlation.flowVsTDS)} ({correlationStrength(correlation.flowVsTDS)})
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-border p-3">
        <p className="text-xs text-muted-foreground mb-2">Class Distribution (last 120 readings)</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          {(Object.keys(labelText) as Array<keyof typeof labelText>).map(key => (
            <div key={key} className="bg-muted/50 rounded-md px-2 py-1.5">
              <span className="text-muted-foreground">{labelText[key]}:</span>{' '}
              <span className="font-semibold text-foreground">{classification.distribution[key]}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
