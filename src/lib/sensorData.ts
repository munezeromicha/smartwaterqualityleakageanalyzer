export type SensorStatus = 'safe' | 'warning' | 'danger';
export type SensorClassLabel =
  | 'SAFE_WATER'
  | 'BAD_WATER'
  | 'LEAK_DETECTED'
  | 'CRITICAL_CONDITION';

export interface SensorReading {
  id: string;
  sourceId: string;
  timestamp: Date;
  pH: number;
  turbidityNTU: number;
  tdsPPM: number;
  flowLS: number;
  leakDetected: boolean;
  valveStatus: 'open' | 'closed';
  waterStatus: SensorStatus;
  firmwareClassification?: SensorClassLabel;
  sampleTimeMs?: number;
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
  pHVsTDS: number;
  turbidityVsTDS: number;
  flowVsTurbidity: number;
  flowVsTDS: number;
  sampleSize: number;
}

export interface SensorClassificationSummary {
  latest: SensorClassLabel;
  distribution: Record<SensorClassLabel, number>;
  riskIndex: number;
}

export interface SensorThresholds {
  pH: { min: number; max: number; warningMin: number; warningMax: number };
  turbidityNTU: { safeMax: number; warningMax: number };
  tdsPPM: { safeMax: number; warningMax: number };
  flowLS: { safeMax: number; leakThreshold: number; warningMax: number };
}

export const THRESHOLDS: SensorThresholds = {
  pH: { min: 6.5, max: 8.5, warningMin: 6.0, warningMax: 9.0 },
  turbidityNTU: { safeMax: 5, warningMax: 10 },
  tdsPPM: { safeMax: 500, warningMax: 800 },
  flowLS: { safeMax: 0.02, leakThreshold: 0.05, warningMax: 0.1 },
};

export const CALIBRATION = {
  pH: {
    // Firmware-calibrated linear model (matches the ESP32 sketch):
    // pH = PH_SLOPE * voltagePH + PH_INTERCEPT
    slope: -5.7,
    intercept: 21.34,
    safeRange: { min: 6.5, max: 8.5 },
    warningRange: { min: 6.0, max: 9.0 },
  },
  turbidityNTU: {
    safeMax: 5,
    warningMax: 10,
  },
  tdsPPM: {
    safeMax: 500,
    warningMax: 800,
  },
  flowLS: {
    // Firmware formula (matches the ESP32 sketch):
    // flowRate(L/s) = pulseCount / (7.5 * 60.0) measured over 1 second
    pulsesPerSecondPerLiterPerMinute: 7.5,
    leakThresholdLS: 0.05,
    warningMaxLS: 0.1,
  },
} as const;

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const DEFAULT_SENSOR_SOURCE_ID = 'arduino-node-01';

export function getStatus(value: number, type: 'pH' | 'turbidityNTU' | 'tdsPPM' | 'flowLS'): SensorStatus {
  switch (type) {
    case 'pH':
      if (value >= THRESHOLDS.pH.min && value <= THRESHOLDS.pH.max) return 'safe';
      if (value >= THRESHOLDS.pH.warningMin && value <= THRESHOLDS.pH.warningMax) return 'warning';
      return 'danger';
    case 'turbidityNTU':
      if (value <= THRESHOLDS.turbidityNTU.safeMax) return 'safe';
      if (value <= THRESHOLDS.turbidityNTU.warningMax) return 'warning';
      return 'danger';
    case 'tdsPPM':
      if (value <= THRESHOLDS.tdsPPM.safeMax) return 'safe';
      if (value <= THRESHOLDS.tdsPPM.warningMax) return 'warning';
      return 'danger';
    case 'flowLS':
      if (value <= THRESHOLDS.flowLS.safeMax) return 'safe';
      if (value <= THRESHOLDS.flowLS.warningMax) return 'warning';
      return 'danger';
  }
}

function evaluateWaterStatus(pH: number, turbidityNTU: number, tdsPPM: number): SensorStatus {
  const pHStatus = getStatus(pH, 'pH');
  const turbidityStatus = getStatus(turbidityNTU, 'turbidityNTU');
  const tdsStatus = getStatus(tdsPPM, 'tdsPPM');

  if (pHStatus === 'danger' || turbidityStatus === 'danger' || tdsStatus === 'danger') {
    return 'danger';
  }

  if (pHStatus === 'warning' || turbidityStatus === 'warning' || tdsStatus === 'warning') {
    return 'warning';
  }

  return 'safe';
}

export function createSensorReading(input: {
  pH: number;
  turbidityNTU: number;
  tdsPPM: number;
  flowLS: number;
  timestamp?: Date;
  sourceId?: string;
  leakDetected?: boolean;
  waterStatusOverride?: SensorStatus;
  firmwareClassification?: SensorClassLabel;
  sampleTimeMs?: number;
}): SensorReading {
  const leakDetected = input.leakDetected ?? input.flowLS > THRESHOLDS.flowLS.leakThreshold;
  const waterStatus = input.waterStatusOverride ?? evaluateWaterStatus(input.pH, input.turbidityNTU, input.tdsPPM);

  return {
    id: createId('reading'),
    sourceId: input.sourceId ?? DEFAULT_SENSOR_SOURCE_ID,
    timestamp: input.timestamp ?? new Date(),
    pH: input.pH,
    turbidityNTU: input.turbidityNTU,
    tdsPPM: input.tdsPPM,
    flowLS: input.flowLS,
    leakDetected,
    valveStatus: leakDetected ? 'closed' : 'open',
    waterStatus,
    firmwareClassification: input.firmwareClassification,
    sampleTimeMs: input.sampleTimeMs,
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

function scoreLowerIsBetter(value: number, safeMax: number, warningMax: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= safeMax) return 100;
  if (value >= warningMax) return 0;
  return clamp(((warningMax - value) / (warningMax - safeMax)) * 100, 0, 100);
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

  const turbidityClarity = scoreLowerIsBetter(
    reading.turbidityNTU,
    CALIBRATION.turbidityNTU.safeMax,
    CALIBRATION.turbidityNTU.warningMax,
  );

  // TDS=0 is commonly a disconnected/un-calibrated probe; treat as missing for UX clarity.
  const tdsSafety =
    Number.isFinite(reading.tdsPPM) && reading.tdsPPM > 0
      ? scoreLowerIsBetter(reading.tdsPPM, CALIBRATION.tdsPPM.safeMax, CALIBRATION.tdsPPM.warningMax)
      : null;

  const flowSafety = scoreLowerIsBetter(
    reading.flowLS,
    CALIBRATION.flowLS.leakThresholdLS,
    CALIBRATION.flowLS.warningMaxLS,
  );

  const scoreParts = [pHScore, turbidityClarity, flowSafety, tdsSafety].filter(
    (value): value is number => typeof value === 'number' && Number.isFinite(value),
  );
  const compositeHealth = scoreParts.length > 0 ? Math.round(scoreParts.reduce((a, b) => a + b, 0) / scoreParts.length) : 0;

  return {
    timestamp: reading.timestamp,
    pH: reading.pH,
    turbidityNTU: reading.turbidityNTU,
    tdsPPM: reading.tdsPPM,
    flowLS: reading.flowLS,
    pHScore,
    turbidityClarity,
    tdsSafety,
    flowSafety,
    compositeHealth,
    classification,
  };
}

export function classifySensorReading(reading: SensorReading): SensorClassLabel {
  if (reading.firmwareClassification) {
    return reading.firmwareClassification;
  }

  const badWater =
    reading.pH < THRESHOLDS.pH.min ||
    reading.pH > THRESHOLDS.pH.max ||
    reading.turbidityNTU > THRESHOLDS.turbidityNTU.safeMax ||
    reading.tdsPPM > THRESHOLDS.tdsPPM.safeMax;

  const leak = reading.leakDetected || reading.flowLS > THRESHOLDS.flowLS.leakThreshold;

  if (!badWater && !leak) return 'SAFE_WATER';
  if (badWater && !leak) return 'BAD_WATER';
  if (!badWater && leak) return 'LEAK_DETECTED';
  return 'CRITICAL_CONDITION';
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
      recent.map(reading => reading.turbidityNTU),
    ),
    pHVsTDS: pearsonCorrelation(
      recent.map(reading => reading.pH),
      recent.map(reading => reading.tdsPPM),
    ),
    turbidityVsTDS: pearsonCorrelation(
      recent.map(reading => reading.turbidityNTU),
      recent.map(reading => reading.tdsPPM),
    ),
    flowVsTurbidity: pearsonCorrelation(
      recent.map(reading => reading.flowLS),
      recent.map(reading => reading.turbidityNTU),
    ),
    flowVsTDS: pearsonCorrelation(
      recent.map(reading => reading.flowLS),
      recent.map(reading => reading.tdsPPM),
    ),
    sampleSize: recent.length,
  };
}

export function getSensorClassificationSummary(readings: SensorReading[]): SensorClassificationSummary {
  const distribution: Record<SensorClassLabel, number> = {
    SAFE_WATER: 0,
    BAD_WATER: 0,
    LEAK_DETECTED: 0,
    CRITICAL_CONDITION: 0,
  };

  const recent = readings.slice(-120);

  for (const reading of recent) {
    distribution[classifySensorReading(reading)] += 1;
  }

  const latest = recent.length > 0 ? classifySensorReading(recent[recent.length - 1]) : 'SAFE_WATER';

  const weightedScore =
    distribution.SAFE_WATER * 0 +
    distribution.BAD_WATER * 45 +
    distribution.LEAK_DETECTED * 70 +
    distribution.CRITICAL_CONDITION * 100;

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
      flow?: number; // L/s
      turbidityNTU?: number;
      pH?: number;
      TDS?: number;
      leak?: boolean;
      badWater?: boolean;
      sensorId?: string;
      classification?: SensorClassLabel;
    };

    if (
      typeof parsed.flow !== 'number' ||
      typeof parsed.turbidityNTU !== 'number' ||
      typeof parsed.pH !== 'number' ||
      typeof parsed.TDS !== 'number'
    ) {
      return null;
    }

    const waterStatusOverride =
      parsed.badWater === true
        ? 'danger'
        : parsed.badWater === false
          ? 'safe'
          : undefined;

    return createSensorReading({
      flowLS: parsed.flow,
      turbidityNTU: parsed.turbidityNTU,
      pH: parsed.pH,
      tdsPPM: parsed.TDS,
      sourceId: parsed.sensorId ?? DEFAULT_SENSOR_SOURCE_ID,
      leakDetected: parsed.leak,
      waterStatusOverride,
      firmwareClassification: parsed.classification,
      sampleTimeMs: parsed.timestamp,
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
  const flowMatch = block.match(/Flow \(L\/s\):\s*([-+]?\d*\.?\d+)/i);
  const turbidityMatch = block.match(/Turbidity \(NTU\):\s*([-+]?\d*\.?\d+)/i);
  const pHMatch = block.match(/pH:\s*([-+]?\d*\.?\d+)/i);
  const tdsMatch = block.match(/TDS \(ppm\):\s*([-+]?\d*\.?\d+)/i);

  if (!flowMatch || !turbidityMatch || !pHMatch || !tdsMatch) {
    return null;
  }

  const flowLS = Number.parseFloat(flowMatch[1]);
  const turbidityNTU = Number.parseFloat(turbidityMatch[1]);
  const pH = Number.parseFloat(pHMatch[1]);
  const tdsPPM = Number.parseFloat(tdsMatch[1]);

  if ([flowLS, turbidityNTU, pH, tdsPPM].some(Number.isNaN)) {
    return null;
  }

  return createSensorReading({
    flowLS,
    turbidityNTU,
    pH,
    tdsPPM,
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
      message: `Leak detected at ${reading.flowLS.toFixed(3)} L/s. Valve closed.`,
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
      message: `Water quality out of range. pH ${reading.pH.toFixed(2)}, turbidity ${reading.turbidityNTU.toFixed(2)} NTU, TDS ${Math.round(reading.tdsPPM)} ppm.`,
      timestamp: reading.timestamp,
      reading,
    });
  } else if (reading.waterStatus === 'warning') {
    alerts.push({
      id: createId('alert'),
      readingId: reading.id,
      kind: 'water-quality',
      severity: 'warning',
      message: `Water quality approaching limits. pH ${reading.pH.toFixed(2)}, turbidity ${reading.turbidityNTU.toFixed(2)} NTU, TDS ${Math.round(reading.tdsPPM)} ppm.`,
      timestamp: reading.timestamp,
      reading,
    });
  }

  return alerts;
}
