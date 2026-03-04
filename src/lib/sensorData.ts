// Simulated sensor data generation
export interface SensorReading {
  id: string;
  timestamp: Date;
  pH: number;
  tds: number;
  turbidity: number;
  flowRate: number;
  aiPrediction: 'safe' | 'warning' | 'danger';
  predictionConfidence: number;
  valveStatus: 'open' | 'closed';
  leakDetected: boolean;
}

export interface SensorThresholds {
  pH: { min: number; max: number };
  tds: { max: number };
  turbidity: { max: number };
  flowRate: { max: number };
}

export const THRESHOLDS: SensorThresholds = {
  pH: { min: 6.5, max: 8.5 },
  tds: { max: 500 },
  turbidity: { max: 5 },
  flowRate: { max: 150 },
};

function randomInRange(min: number, max: number): number {
  return Math.round((Math.random() * (max - min) + min) * 100) / 100;
}

export function generateReading(): Omit<SensorReading, 'id'> {
  const pH = randomInRange(5.5, 9.5);
  const tds = randomInRange(50, 700);
  const turbidity = randomInRange(0.1, 8);
  const flowRate = randomInRange(10, 200);

  const pHSafe = pH >= THRESHOLDS.pH.min && pH <= THRESHOLDS.pH.max;
  const tdsSafe = tds <= THRESHOLDS.tds.max;
  const turbiditySafe = turbidity <= THRESHOLDS.turbidity.max;
  const flowSafe = flowRate <= THRESHOLDS.flowRate.max;
  const leakDetected = flowRate > THRESHOLDS.flowRate.max;

  const safeCount = [pHSafe, tdsSafe, turbiditySafe, flowSafe].filter(Boolean).length;
  const aiPrediction: SensorReading['aiPrediction'] =
    safeCount === 4 ? 'safe' : safeCount >= 2 ? 'warning' : 'danger';
  const predictionConfidence = randomInRange(75, 99);

  return {
    timestamp: new Date(),
    pH,
    tds,
    turbidity,
    flowRate,
    aiPrediction,
    predictionConfidence,
    valveStatus: aiPrediction === 'danger' ? 'closed' : 'open',
    leakDetected,
  };
}

export function generateHistoricalData(hours: number = 24): SensorReading[] {
  const data: SensorReading[] = [];
  const now = Date.now();
  for (let i = hours * 6; i >= 0; i--) {
    const reading = generateReading();
    data.push({
      ...reading,
      id: `reading-${i}`,
      timestamp: new Date(now - i * 10 * 60 * 1000), // every 10 min
    });
  }
  return data;
}

export function getStatus(value: number, type: 'pH' | 'tds' | 'turbidity' | 'flowRate'): 'safe' | 'warning' | 'danger' {
  switch (type) {
    case 'pH':
      if (value >= 6.5 && value <= 8.5) return 'safe';
      if (value >= 6.0 && value <= 9.0) return 'warning';
      return 'danger';
    case 'tds':
      if (value <= 300) return 'safe';
      if (value <= 500) return 'warning';
      return 'danger';
    case 'turbidity':
      if (value <= 3) return 'safe';
      if (value <= 5) return 'warning';
      return 'danger';
    case 'flowRate':
      if (value <= 100) return 'safe';
      if (value <= 150) return 'warning';
      return 'danger';
  }
}
