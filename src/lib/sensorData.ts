export type SensorStatus = 'safe' | 'warning' | 'danger';
export type SensorClassLabel =
  | 'safe'
  | 'quality-warning'
  | 'quality-danger'
  | 'leak-warning'
  | 'critical';

export interface SensorReading {
  id: string;
  sourceId: string;
  timestamp: Date;
  pH: number;
  turbidity: number;
  flowRate: number;
  leakDetected: boolean;
  valveStatus: 'open' | 'closed';
  waterStatus: SensorStatus;
}

export interface SensorAlert {
  id: string;
  readingId: string;
  kind: 'leak' | 'water-quality';
  severity: 'warning' | 'critical';
  message: string;
  timestamp: Date;
  reading: SensorReading;
}

export interface SensorCorrelationSummary {
  pHVsTurbidity: number;
  pHVsFlowRate: number;
  turbidityVsFlowRate: number;
  sampleSize: number;
}

export interface SensorClassificationSummary {
  latest: SensorClassLabel;
  distribution: Record<SensorClassLabel, number>;
  riskIndex: number;
}

export interface SensorThresholds {
  pH: { min: number; max: number; warningMin: number; warningMax: number };
  turbidity: { safeMin: number; warningMin: number };
  flowRate: { safeMax: number; leakThreshold: number };
}

export const THRESHOLDS: SensorThresholds = {
  pH: { min: 6.5, max: 8.5, warningMin: 6.0, warningMax: 9.0 },
  turbidity: { safeMin: 3400, warningMin: 3000 },
  flowRate: { safeMax: 2.5, leakThreshold: 3.0 },
};

export const CALIBRATION = {
  pH: {
    referenceVoltage: 2.5,
    voltsPerPH: 0.18,
    safeRange: { min: 6.5, max: 8.5 },
    warningRange: { min: 6.0, max: 9.0 },
  },
  turbidity: {
    cleanReference: 3400,
    dirtyReference: 3000,
  },
  flowRate: {
    pulsesPerLiterPerSecond: 7.5,
    leakThresholdLpm: 3.0,
  },
} as const;

const PH_ADC_MAX = 4095;

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const DEFAULT_SENSOR_SOURCE_ID = 'arduino-node-01';

export function getStatus(value: number, type: 'pH' | 'turbidity' | 'flowRate'): SensorStatus {
  switch (type) {
    case 'pH':
      if (value >= THRESHOLDS.pH.min && value <= THRESHOLDS.pH.max) return 'safe';
      if (value >= THRESHOLDS.pH.warningMin && value <= THRESHOLDS.pH.warningMax) return 'warning';
      return 'danger';
    case 'turbidity':
      if (value >= THRESHOLDS.turbidity.safeMin) return 'safe';
      if (value >= THRESHOLDS.turbidity.warningMin) return 'warning';
      return 'danger';
    case 'flowRate':
      if (value <= THRESHOLDS.flowRate.safeMax) return 'safe';
      if (value <= THRESHOLDS.flowRate.leakThreshold) return 'warning';
      return 'danger';
  }
}

function evaluateWaterStatus(pH: number, turbidity: number): SensorStatus {
  const pHStatus = getStatus(pH, 'pH');
  const turbidityStatus = getStatus(turbidity, 'turbidity');

  if (pHStatus === 'danger' || turbidityStatus === 'danger') {
    return 'danger';
  }

  if (pHStatus === 'warning' || turbidityStatus === 'warning') {
    return 'warning';
  }

  return 'safe';
}

function sanitizeTurbidityValue(turbidity: number): number {
  if (turbidity <= 100) {
    // If firmware sends % clarity, convert back to an approximate raw-like value for shared thresholds.
    return Math.round((turbidity / 100) * PH_ADC_MAX);
  }

  return turbidity;
}

export function createSensorReading(input: {
  pH: number;
  turbidity: number;
  flowRate: number;
  timestamp?: Date;
  sourceId?: string;
  leakDetected?: boolean;
  waterStatusOverride?: SensorStatus;
}): SensorReading {
  const normalizedTurbidity = sanitizeTurbidityValue(input.turbidity);
  const leakDetected = input.leakDetected ?? input.flowRate > THRESHOLDS.flowRate.leakThreshold;
  const waterStatus = input.waterStatusOverride ?? evaluateWaterStatus(input.pH, normalizedTurbidity);

  return {
    id: createId('reading'),
    sourceId: input.sourceId ?? DEFAULT_SENSOR_SOURCE_ID,
    timestamp: input.timestamp ?? new Date(),
    pH: input.pH,
    turbidity: normalizedTurbidity,
    flowRate: input.flowRate,
    leakDetected,
    valveStatus: leakDetected ? 'closed' : 'open',
    waterStatus,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function scoreWithinRange(value: number, minSafe: number, maxSafe: number, minWarn: number, maxWarn: number): number {
  if (value >= minSafe && value <= maxSafe) {
    return 100;
  }

  if (value < minSafe) {
    if (value <= minWarn) {
      return 0;
    }

    return clamp(((value - minWarn) / (minSafe - minWarn)) * 100, 0, 100);
  }

  if (value > maxSafe) {
    if (value >= maxWarn) {
      return 0;
    }

    return clamp(((maxWarn - value) / (maxWarn - maxSafe)) * 100, 0, 100);
  }

  return 0;
}

export function getNormalizedChartSeries(reading: SensorReading) {
  const classification = classifySensorReading(reading);
  const pHScore = scoreWithinRange(
    reading.pH,
    CALIBRATION.pH.safeRange.min,
    CALIBRATION.pH.safeRange.max,
    CALIBRATION.pH.warningRange.min,
    CALIBRATION.pH.warningRange.max,
  );

  const turbidityClarity = clamp(
    ((reading.turbidity - CALIBRATION.turbidity.dirtyReference) /
      (CALIBRATION.turbidity.cleanReference - CALIBRATION.turbidity.dirtyReference)) * 100,
    0,
    100,
  );

  const flowSafety = clamp(
    (1 - reading.flowRate / CALIBRATION.flowRate.leakThresholdLpm) * 100,
    0,
    100,
  );

  const compositeHealth = Math.round((pHScore + turbidityClarity + flowSafety) / 3);

  return {
    timestamp: reading.timestamp,
    pH: reading.pH,
    turbidity: reading.turbidity,
    flowRate: reading.flowRate,
    pHScore,
    turbidityClarity,
    flowSafety,
    compositeHealth,
    classification,
  };
}

export function classifySensorReading(reading: SensorReading): SensorClassLabel {
  const flowStatus = getStatus(reading.flowRate, 'flowRate');

  if (reading.leakDetected && reading.waterStatus === 'danger') {
    return 'critical';
  }

  if (reading.leakDetected || flowStatus === 'danger') {
    return 'leak-warning';
  }

  if (reading.waterStatus === 'danger') {
    return 'quality-danger';
  }

  if (reading.waterStatus === 'warning' || flowStatus === 'warning') {
    return 'quality-warning';
  }

  return 'safe';
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  if (xs.length !== ys.length || xs.length < 3) {
    return 0;
  }

  const n = xs.length;
  const meanX = xs.reduce((sum, value) => sum + value, 0) / n;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / n;

  let numerator = 0;
  let sumSqX = 0;
  let sumSqY = 0;

  for (let i = 0; i < n; i += 1) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;

    numerator += dx * dy;
    sumSqX += dx * dx;
    sumSqY += dy * dy;
  }

  const denominator = Math.sqrt(sumSqX * sumSqY);
  if (denominator === 0) {
    return 0;
  }

  return clamp(numerator / denominator, -1, 1);
}

export function getSensorCorrelationSummary(readings: SensorReading[]): SensorCorrelationSummary {
  const recent = readings.slice(-120);

  return {
    pHVsTurbidity: pearsonCorrelation(
      recent.map(reading => reading.pH),
      recent.map(reading => reading.turbidity),
    ),
    pHVsFlowRate: pearsonCorrelation(
      recent.map(reading => reading.pH),
      recent.map(reading => reading.flowRate),
    ),
    turbidityVsFlowRate: pearsonCorrelation(
      recent.map(reading => reading.turbidity),
      recent.map(reading => reading.flowRate),
    ),
    sampleSize: recent.length,
  };
}

export function getSensorClassificationSummary(readings: SensorReading[]): SensorClassificationSummary {
  const distribution: Record<SensorClassLabel, number> = {
    safe: 0,
    'quality-warning': 0,
    'quality-danger': 0,
    'leak-warning': 0,
    critical: 0,
  };

  const recent = readings.slice(-120);

  for (const reading of recent) {
    distribution[classifySensorReading(reading)] += 1;
  }

  const latest = recent.length > 0 ? classifySensorReading(recent[recent.length - 1]) : 'safe';

  const weightedScore =
    distribution.safe * 0 +
    distribution['quality-warning'] * 25 +
    distribution['quality-danger'] * 55 +
    distribution['leak-warning'] * 70 +
    distribution.critical * 100;

  const riskIndex = recent.length > 0 ? Math.round(weightedScore / recent.length) : 0;

  return {
    latest,
    distribution,
    riskIndex,
  };
}

function parseArduinoJson(readingLine: string): SensorReading | null {
  const trimmed = readingLine.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) {
    return null;
  }

  try {
    const parsed = JSON.parse(trimmed) as {
      timestamp?: number;
      flow?: number;
      turbidity?: number;
      pH?: number;
      leak?: boolean;
      badWater?: boolean;
      sensorId?: string;
    };

    if (typeof parsed.flow !== 'number' || typeof parsed.turbidity !== 'number' || typeof parsed.pH !== 'number') {
      return null;
    }

    const waterStatusOverride =
      parsed.badWater === true
        ? 'danger'
        : parsed.badWater === false
          ? 'safe'
          : undefined;

    return createSensorReading({
      flowRate: parsed.flow,
      turbidity: parsed.turbidity,
      pH: parsed.pH,
      sourceId: parsed.sensorId ?? DEFAULT_SENSOR_SOURCE_ID,
      leakDetected: parsed.leak,
      waterStatusOverride,
      timestamp: new Date(),
    });
  } catch {
    return null;
  }
}

export function parseArduinoReading(block: string): SensorReading | null {
  const parsedJson = parseArduinoJson(block);
  if (parsedJson) {
    return parsedJson;
  }

  const sourceIdMatch = block.match(/(?:Sensor ID|Device ID):\s*([A-Za-z0-9_-]+)/i);
  const flowMatch = block.match(/Flow Rate \(L\/min\):\s*([-+]?\d*\.?\d+)/i);
  const turbidityMatch = block.match(/Turbidity Value:\s*([-+]?\d*\.?\d+)/i);
  const turbidityPercentMatch = block.match(/Turbidity \(%\s*Clean\):\s*([-+]?\d*\.?\d+)/i);
  const pHMatch = block.match(/pH Value:\s*([-+]?\d*\.?\d+)/i);

  if (!flowMatch || (!turbidityMatch && !turbidityPercentMatch) || !pHMatch) {
    return null;
  }

  const flowRate = Number.parseFloat(flowMatch[1]);
  const turbidity = Number.parseFloat((turbidityMatch ?? turbidityPercentMatch)?.[1] ?? 'NaN');
  const pH = Number.parseFloat(pHMatch[1]);

  if ([flowRate, turbidity, pH].some(Number.isNaN)) {
    return null;
  }

  const isPercentInput = Boolean(turbidityPercentMatch) && !turbidityMatch;

  return createSensorReading({
    flowRate,
    turbidity: isPercentInput ? Math.round((turbidity / 100) * PH_ADC_MAX) : turbidity,
    pH,
    sourceId: sourceIdMatch?.[1] ?? DEFAULT_SENSOR_SOURCE_ID,
  });
}

export function buildAlerts(reading: SensorReading): SensorAlert[] {
  const alerts: SensorAlert[] = [];

  if (reading.leakDetected) {
    alerts.push({
      id: createId('alert'),
      readingId: reading.id,
      kind: 'leak',
      severity: 'critical',
      message: `Leak detected at ${reading.flowRate.toFixed(2)} L/min. Valve closed.`,
      timestamp: reading.timestamp,
      reading,
    });
  }

  if (reading.waterStatus === 'danger') {
    alerts.push({
      id: createId('alert'),
      readingId: reading.id,
      kind: 'water-quality',
      severity: 'critical',
      message: `Water quality out of range. pH ${reading.pH.toFixed(2)}, turbidity ${Math.round(reading.turbidity)}.`,
      timestamp: reading.timestamp,
      reading,
    });
  } else if (reading.waterStatus === 'warning') {
    alerts.push({
      id: createId('alert'),
      readingId: reading.id,
      kind: 'water-quality',
      severity: 'warning',
      message: `Water quality approaching limits. pH ${reading.pH.toFixed(2)}, turbidity ${Math.round(reading.turbidity)}.`,
      timestamp: reading.timestamp,
      reading,
    });
  }

  return alerts;
}
