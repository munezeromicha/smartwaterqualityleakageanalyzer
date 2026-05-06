import { SensorReading } from '@/lib/sensorData';
import { getNormalizedChartSeries } from '@/lib/sensorData';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useMemo, useState } from 'react';

interface Props {
  data: SensorReading[];
}

const chartColors = {
  pH: '#0ea5e9',
  turbidity: '#14b8a6',
  flowRate: '#f59e0b',
};

export default function SensorCharts({ data }: Props) {
  const [selectedMetric, setSelectedMetric] = useState<'all' | 'pH' | 'turbidity' | 'flowRate'>('all');

  const chartData = useMemo(() =>
    data.slice(-60).map(reading => ({
      time: reading.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      ...getNormalizedChartSeries(reading),
    })), [data]);

  const metrics = ['pH', 'turbidity', 'flowRate'] as const;
  const labels = { pH: 'pH Stability', turbidity: 'Turbidity Clarity', flowRate: 'Flow Safety' };

  if (data.length === 0) {
    return (
      <div className="glass-card rounded-xl p-5">
        <h3 className="text-lg font-semibold text-foreground mb-2">Historical Trends</h3>
        <p className="text-sm text-muted-foreground">
          Connect the Arduino to start collecting live readings for the chart.
        </p>
      </div>
    );
  }

  const chartTitle = {
    pH: 'pH Stability Score',
    turbidity: 'Turbidity Clarity Score',
    flowRate: 'Flow Safety Score',
  };

  return (
    <div className="glass-card rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h3 className="text-lg font-semibold text-foreground">Historical Trends</h3>
        <div className="flex gap-1.5">
          <button
            onClick={() => setSelectedMetric('all')}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${selectedMetric === 'all' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}
          >
            All
          </button>
          {metrics.map(m => (
            <button
              key={m}
              onClick={() => setSelectedMetric(m)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${selectedMetric === m ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}
            >
              {labels[m]}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground mb-3">
        Normalized scores use the live calibration rules documented in the project notes. Raw values remain available in the tooltip.
      </p>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="time" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
            <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
            <Tooltip
              contentStyle={{
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
                fontSize: '12px',
              }}
              formatter={(value: number, name: string, props) => {
                const payload = props.payload as {
                  pH?: number;
                  turbidity?: number;
                  flowRate?: number;
                  pHScore?: number;
                  turbidityClarity?: number;
                  flowSafety?: number;
                };

                if (name === 'pHScore') {
                  return [`${Math.round(value)} / 100`, `pH stability (${payload.pH?.toFixed(2)} pH)`];
                }

                if (name === 'turbidityClarity') {
                  return [`${Math.round(value)} / 100`, `Turbidity clarity (${Math.round(payload.turbidity ?? 0)} raw)`];
                }

                if (name === 'flowSafety') {
                  return [`${Math.round(value)} / 100`, `Flow safety (${(payload.flowRate ?? 0).toFixed(2)} L/min)`];
                }

                return [value, name];
              }}
            />
            <Legend />
            {(selectedMetric === 'all' || selectedMetric === 'pH') && (
              <Line type="monotone" dataKey="pHScore" stroke={chartColors.pH} strokeWidth={2} dot={false} name={chartTitle.pH} />
            )}
            {(selectedMetric === 'all' || selectedMetric === 'turbidity') && (
              <Line type="monotone" dataKey="turbidityClarity" stroke={chartColors.turbidity} strokeWidth={2} dot={false} name={chartTitle.turbidity} />
            )}
            {(selectedMetric === 'all' || selectedMetric === 'flowRate') && (
              <Line type="monotone" dataKey="flowSafety" stroke={chartColors.flowRate} strokeWidth={2} dot={false} name={chartTitle.flowRate} />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
