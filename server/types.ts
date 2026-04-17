// Type definitions for sensor readings
export interface SensorReading {
  id?: number;
  sensor_id: string;
  sample_time_ms: number;
  recorded_at?: string;
  flow_l_s: number;
  turbidity_ntu: number;
  tds_ppm: number;
  ph_value: number;
  classification?: string | null;
  leak_detected: boolean;
  bad_water: boolean;
  raw_payload?: Record<string, unknown>;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}
