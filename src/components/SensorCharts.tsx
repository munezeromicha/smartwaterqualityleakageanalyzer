import { SensorReading } from '@/lib/sensorData';
import { getNormalizedChartSeries } from '@/lib/sensorData';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useMemo } from 'react';

interface Props {
  data: SensorReading[];
}

// Bold, high-contrast palette for clear multi-line separation
const chartColors = {
  pH: '#2563EB', // blue-600
  turbidity: '#16A34A', // green-600
  tds: '#7C3AED', // violet-600
  flow: '#F97316', // orange-500
};

export default function SensorCharts({ data }: Props) {
  const chartData = useMemo(() =>
    data.slice(-60).map(reading => ({
      time: reading.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      ...getNormalizedChartSeries(reading),
    })), [data]);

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

  return (
    <div className="glass-card rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h3 className="text-lg font-semibold text-foreground">Historical Trends</h3>
      </div>
      <p className="text-xs text-muted-foreground mb-3">
        Each sensor is normalized to a 0–100% health score so all four sensors can share one time-series chart. Raw values remain available in the tooltip.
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
                  turbidityNTU?: number;
                  tdsPPM?: number;
                  flowLS?: number;
                  pHScore?: number;
                  turbidityClarity?: number;
                  tdsSafety?: number | null;
                  flowSafety?: number;
                };

                if (name === 'pHScore') {
                  return [`${Math.round(value)}%`, `pH stability (${payload.pH?.toFixed(2)} pH)`];
                }

                if (name === 'turbidityClarity') {
                  return [`${Math.round(value)}%`, `Turbidity clarity (${(payload.turbidityNTU ?? 0).toFixed(2)} NTU)`];
                }

                if (name === 'tdsSafety') {
                  if (payload.tdsSafety === null) {
                    return ['N/A', `TDS safety (no signal)`];
                  }
                  return [`${Math.round(value)}%`, `TDS safety (${Math.round(payload.tdsPPM ?? 0)} ppm)`];
                }

                if (name === 'flowSafety') {
                  return [`${Math.round(value)}%`, `Flow safety (${(payload.flowLS ?? 0).toFixed(3)} L/s)`];
                }

                return [value, name];
              }}
            />
            <Legend />
            <Line
              type="monotone"
              dataKey="pHScore"
              stroke={chartColors.pH}
              strokeWidth={3}
              dot={false}
              activeDot={{ r: 5 }}
              name="pH (%)"
            />
            <Line
              type="monotone"
              dataKey="turbidityClarity"
              stroke={chartColors.turbidity}
              strokeWidth={3}
              dot={false}
              activeDot={{ r: 5 }}
              name="Turbidity (%)"
            />
            <Line
              type="monotone"
              dataKey="tdsSafety"
              stroke={chartColors.tds}
              strokeWidth={3}
              dot={false}
              activeDot={{ r: 5 }}
              name="TDS (%)"
            />
            <Line
              type="monotone"
              dataKey="flowSafety"
              stroke={chartColors.flow}
              strokeWidth={3}
              dot={false}
              activeDot={{ r: 5 }}
              name="Flow (%)"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
