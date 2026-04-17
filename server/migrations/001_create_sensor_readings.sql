-- Sensor readings table for Smart Water Quality & Leakage Analyzer
-- Matches firmware JSON keys (flow L/s, turbidity NTU, TDS ppm).

CREATE TABLE IF NOT EXISTS sensor_readings (
  id BIGSERIAL PRIMARY KEY,
  sensor_id TEXT NOT NULL,
  sample_time_ms BIGINT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  flow_l_s DOUBLE PRECISION NOT NULL,
  turbidity_ntu DOUBLE PRECISION NOT NULL,
  tds_ppm DOUBLE PRECISION NOT NULL,
  ph_value DOUBLE PRECISION NOT NULL,
  classification TEXT NULL,
  leak_detected BOOLEAN NOT NULL,
  bad_water BOOLEAN NOT NULL,
  raw_payload JSONB NULL
);

CREATE INDEX IF NOT EXISTS idx_sensor_readings_recorded_at ON sensor_readings (recorded_at);
CREATE INDEX IF NOT EXISTS idx_sensor_readings_sensor_id_recorded_at ON sensor_readings (sensor_id, recorded_at DESC);
