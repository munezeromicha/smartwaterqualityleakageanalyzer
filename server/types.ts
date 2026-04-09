// Type definitions for sensor readings
export interface SensorReading {
  id?: number;
  sensor_id: string;
  sample_time_ms: number;
  recorded_at?: string;
  flow_rate_l_min: number;
  turbidity_value: number;
  turbidity_clarity_percent: number;
  ph_value: number;
  leak_detected: boolean;
  water_safe: boolean;
  raw_payload?: Record<string, any>;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}
