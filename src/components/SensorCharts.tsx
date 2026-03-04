import { SensorReading } from '@/lib/sensorData';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useMemo, useState } from 'react';

interface Props {
  data: SensorReading[];
}

const chartColors = {
  pH: '#0ea5e9',
  tds: '#14b8a6',
  turbidity: '#f59e0b',
  flowRate: '#8b5cf6',
};

export default function SensorCharts({ data }: Props) {
  const [selectedMetric, setSelectedMetric] = useState<'all' | 'pH' | 'tds' | 'turbidity' | 'flowRate'>('all');

  const chartData = useMemo(() =>
    data.slice(-60).map(d => ({
      time: d.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      pH: d.pH,
      tds: d.tds,
      turbidity: d.turbidity,
      flowRate: d.flowRate,
    })), [data]);

  const metrics = ['pH', 'tds', 'turbidity', 'flowRate'] as const;
  const labels = { pH: 'pH Level', tds: 'TDS (ppm)', turbidity: 'Turbidity (NTU)', flowRate: 'Flow Rate (L/min)' };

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
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="time" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
            <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
            <Tooltip
              contentStyle={{
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
                fontSize: '12px',
              }}
            />
            <Legend />
            {(selectedMetric === 'all' || selectedMetric === 'pH') && (
              <Line type="monotone" dataKey="pH" stroke={chartColors.pH} strokeWidth={2} dot={false} name="pH" />
            )}
            {(selectedMetric === 'all' || selectedMetric === 'tds') && (
              <Line type="monotone" dataKey="tds" stroke={chartColors.tds} strokeWidth={2} dot={false} name="TDS" />
            )}
            {(selectedMetric === 'all' || selectedMetric === 'turbidity') && (
              <Line type="monotone" dataKey="turbidity" stroke={chartColors.turbidity} strokeWidth={2} dot={false} name="Turbidity" />
            )}
            {(selectedMetric === 'all' || selectedMetric === 'flowRate') && (
              <Line type="monotone" dataKey="flowRate" stroke={chartColors.flowRate} strokeWidth={2} dot={false} name="Flow Rate" />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
