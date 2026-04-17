-- Upgrade an existing sensor_readings table to the current schema expected by the backend/seed.
-- This is safe to run multiple times.

ALTER TABLE IF EXISTS sensor_readings
  ADD COLUMN IF NOT EXISTS sensor_id TEXT NOT NULL DEFAULT 'arduino-node-01',
  ADD COLUMN IF NOT EXISTS sample_time_ms BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS flow_l_s DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS turbidity_ntu DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tds_ppm DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ph_value DOUBLE PRECISION NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS classification TEXT NULL,
  ADD COLUMN IF NOT EXISTS leak_detected BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS bad_water BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS raw_payload JSONB NULL;

-- Backfill from older column names if they exist.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'sensor_readings' AND column_name = 'flow_rate_l_min'
  ) THEN
    UPDATE sensor_readings
      SET flow_l_s = COALESCE(flow_l_s, 0) + (COALESCE(flow_rate_l_min, 0)::double precision / 60.0)
      WHERE (flow_l_s IS NULL OR flow_l_s = 0) AND flow_rate_l_min IS NOT NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'sensor_readings' AND column_name = 'turbidity_value'
  ) THEN
    UPDATE sensor_readings
      SET turbidity_ntu = COALESCE(turbidity_ntu, 0) + COALESCE(turbidity_value, 0)::double precision
      WHERE (turbidity_ntu IS NULL OR turbidity_ntu = 0) AND turbidity_value IS NOT NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_sensor_readings_recorded_at ON sensor_readings (recorded_at);
CREATE INDEX IF NOT EXISTS idx_sensor_readings_sensor_id_recorded_at ON sensor_readings (sensor_id, recorded_at DESC);

