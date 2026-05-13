import { SensorReading, getStatus } from '@/lib/sensorData';

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

interface BackendReading {
  id: number;
  sensor_id: string;
  sample_time_ms: number | null;
  recorded_at: string;
  // New schema fields
  flow_l_s?: number | string;
  turbidity_ntu?: number | string;
  tds_ppm?: number | string;
  // Backward-compatible fields (older seed/API responses)
  flow_rate_l_min?: number | string;
  turbidity_value?: number | string;
  turbidity_clarity_percent?: number | string;
  ph_value: number | string;
  classification: string | null;
  leak_detected: boolean;
  bad_water?: boolean;
  water_safe?: boolean;
}

const API_URL = '/api';

function toNumber(value: number | string): number {
  if (typeof value === 'number') {
    return value;
  }

  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function toFrontendReading(reading: BackendReading): SensorReading | null {
  const pH = toNumber(reading.ph_value);
  const flowLSRaw =
    reading.flow_l_s ??
    (typeof reading.flow_rate_l_min !== 'undefined' ? toNumber(reading.flow_rate_l_min) / 60 : Number.NaN);
  const flowLS = toNumber(flowLSRaw);

  const turbidityNTU =
    typeof reading.turbidity_ntu !== 'undefined'
      ? toNumber(reading.turbidity_ntu)
      : typeof reading.turbidity_clarity_percent !== 'undefined'
        ? (1 - clampNumber(toNumber(reading.turbidity_clarity_percent), 0, 100) / 100) * 10
        : Number.NaN;

  const tdsPPM = typeof reading.tds_ppm !== 'undefined' ? toNumber(reading.tds_ppm) : 0;

  if ([pH, turbidityNTU, flowLS].some(value => Number.isNaN(value))) {
    return null;
  }

  const pHStatus = getStatus(pH, 'pH');
  const turbidityStatus = getStatus(turbidityNTU, 'turbidityNTU');
  const tdsStatus = getStatus(tdsPPM, 'tdsPPM');
  const waterStatus =
    pHStatus === 'danger' || turbidityStatus === 'danger' || tdsStatus === 'danger'
      ? 'danger'
      : pHStatus === 'warning' || turbidityStatus === 'warning' || tdsStatus === 'warning'
        ? 'warning'
        : 'safe';

  return {
    // Use a stable id so refresh/merge can dedupe correctly.
    id: `db-${reading.id}`,
    sourceId: reading.sensor_id,
    flowLS,
    turbidityNTU,
    tdsPPM,
    pH,
    leakDetected: reading.leak_detected,
    valveStatus: reading.leak_detected ? 'closed' : 'open',
    waterStatus,
    timestamp: new Date(reading.recorded_at),
    firmwareClassification: (reading.classification as SensorReading['firmwareClassification']) ?? undefined,
    sampleTimeMs: reading.sample_time_ms ?? undefined,
  } satisfies SensorReading;
}

export async function saveSensorReadingToBackend(reading: SensorReading): Promise<SensorReading> {
  const response = await fetch(`${API_URL}/readings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sensor_id: reading.sourceId,
      sample_time_ms: reading.sampleTimeMs ?? reading.timestamp.getTime(),
      flow_l_s: reading.flowLS,
      turbidity_ntu: reading.turbidityNTU,
      tds_ppm: reading.tdsPPM,
      ph_value: reading.pH,
      classification: reading.firmwareClassification ?? null,
      leak_detected: reading.leakDetected,
      bad_water: reading.waterStatus !== 'safe',
      raw_payload: {
        reading_id: reading.id,
        valve_status: reading.valveStatus,
        water_status: reading.waterStatus,
        timestamp: reading.timestamp.toISOString(),
      },
    }),
  });

  const json = (await response.json()) as ApiResponse<BackendReading>;

  if (!response.ok || !json.success || !json.data) {
    throw new Error(json.message || `Failed to save reading: ${response.status}`);
  }

  const mapped = toFrontendReading(json.data);
  if (!mapped) {
    throw new Error('Saved reading could not be parsed from backend response.');
  }

  return mapped;
}

export async function fetchRecentReadingsFromBackend(limit: number = 500): Promise<SensorReading[]> {
  try {
    const response = await fetch(`${API_URL}/readings?limit=${limit}`);

    if (!response.ok) {
      throw new Error(`Failed to fetch readings: ${response.status}`);
    }

    const json = (await response.json()) as ApiResponse<BackendReading[]>;

    if (!json.success || !json.data) {
      return [];
    }

    return json.data
      .map((reading) => toFrontendReading(reading))
      .filter((r): r is SensorReading => r !== null);
  } catch (error) {
    console.error('Error fetching readings from backend:', error);
    return [];
  }
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export async function fetchReadingsPageFromBackend(options: {
  limit: number;
  offset: number;
  sensorId?: string;
}): Promise<BackendReading[]> {
  const params = new URLSearchParams();
  params.set('limit', String(options.limit));
  params.set('offset', String(options.offset));
  if (options.sensorId) params.set('sensor_id', options.sensorId);

  const response = await fetch(`${API_URL}/readings?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch readings: ${response.status}`);
  }

  const json = (await response.json()) as ApiResponse<BackendReading[]>;
  return json.data ?? [];
}

export async function getReadingCountFromBackend(): Promise<number> {
  try {
    const response = await fetch(`${API_URL}/readings/count`);

    if (!response.ok) {
      throw new Error(`Failed to get reading count: ${response.status}`);
    }

    const json = (await response.json()) as ApiResponse<{ count: number }>;
    return json.data?.count ?? 0;
  } catch (error) {
    console.error('Error getting reading count from backend:', error);
    return 0;
  }
}

export async function clearReadingsFromBackend(): Promise<void> {
  try {
    const response = await fetch(`${API_URL}/readings`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error(`Failed to clear readings: ${response.status}`);
    }
  } catch (error) {
    console.error('Error clearing readings from backend:', error);
  }
}

export async function runLatestAnalysisOnBackend(): Promise<void> {
  const response = await fetch(`${API_URL}/analysis/run`, { method: 'POST' });
  const json = (await response.json()) as ApiResponse<{ started: boolean; running: boolean }>;
  if (!response.ok || !json.success) {
    throw new Error(json.message || `Failed to start analysis: ${response.status}`);
  }
}

export async function fetchLatestAnalysisReport(): Promise<Record<string, unknown> | null> {
  const response = await fetch(`${API_URL}/analysis/latest`);
  if (!response.ok) {
    return null;
  }
  const json = (await response.json()) as ApiResponse<Record<string, unknown>>;
  return json.success ? (json.data ?? null) : null;
}
