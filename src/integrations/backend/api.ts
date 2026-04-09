import { CALIBRATION, SensorReading, getStatus } from '@/lib/sensorData';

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
  flow_rate_l_min: number;
  turbidity_value: number;
  turbidity_clarity_percent: number;
  ph_value: number;
  leak_detected: boolean;
  water_safe: boolean;
}

const API_URL = '/api';

export async function saveSensorReadingToBackend(reading: SensorReading): Promise<void> {
  try {
    const turbidityClarity = Math.min(
      100,
      Math.max(
        0,
        ((reading.turbidity - CALIBRATION.turbidity.dirtyReference) /
          (CALIBRATION.turbidity.cleanReference - CALIBRATION.turbidity.dirtyReference)) *
          100,
      ),
    );

    const response = await fetch(`${API_URL}/readings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sensor_id: reading.sourceId,
        sample_time_ms: reading.timestamp.getTime(),
        flow_rate_l_min: reading.flowRate,
        turbidity_value: reading.turbidity,
        turbidity_clarity_percent: turbidityClarity,
        ph_value: reading.pH,
        leak_detected: reading.leakDetected,
        water_safe: reading.waterStatus === 'safe',
        raw_payload: {
          reading_id: reading.id,
          valve_status: reading.valveStatus,
          water_status: reading.waterStatus,
          timestamp: reading.timestamp.toISOString(),
        },
      }),
    });

    if (!response.ok) {
      const error = (await response.json()) as ApiResponse<null>;
      throw new Error(error.message || `Failed to save reading: ${response.status}`);
    }
  } catch (error) {
    console.error('Error saving reading to backend:', error);
    // Don't throw - allow the app to continue with local storage fallback
  }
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

    // Convert backend response to frontend SensorReading format
    return json.data
      .map((reading, index) => {
        try {
          const pHStatus = getStatus(reading.ph_value, 'pH');
          const turbidityStatus = getStatus(reading.turbidity_value, 'turbidity');
          const waterStatus =
            pHStatus === 'danger' || turbidityStatus === 'danger'
              ? 'danger'
              : pHStatus === 'warning' || turbidityStatus === 'warning'
                ? 'warning'
                : 'safe';

          return {
            id: `db-${reading.id}-${index}`,
            sourceId: reading.sensor_id,
            flowRate: reading.flow_rate_l_min,
            turbidity: reading.turbidity_value,
            pH: reading.ph_value,
            leakDetected: reading.leak_detected,
            valveStatus: reading.leak_detected ? 'closed' : 'open',
            waterStatus,
            timestamp: new Date(reading.recorded_at),
          } satisfies SensorReading;
        } catch {
          return null;
        }
      })
      .filter((r) => r !== null) as SensorReading[];
  } catch (error) {
    console.error('Error fetching readings from backend:', error);
    return [];
  }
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
