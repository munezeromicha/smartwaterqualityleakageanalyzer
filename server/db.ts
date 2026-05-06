import { Pool, QueryResult } from 'pg';
import { SensorReading } from './types';

// Create connection pool
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Health check connection
pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
});

export async function testConnection(): Promise<boolean> {
  try {
    const result = await pool.query('SELECT NOW()');
    console.log('✅ Database connected at:', result.rows[0].now);
    return true;
  } catch (err) {
    console.error('❌ Database connection failed:', err);
    return false;
  }
}

// Save a single sensor reading
export async function saveSensorReading(reading: SensorReading): Promise<SensorReading> {
  const query = `
    INSERT INTO sensor_readings (
      sensor_id,
      sample_time_ms,
      flow_l_s,
      turbidity_ntu,
      tds_ppm,
      ph_value,
      classification,
      leak_detected,
      bad_water,
      raw_payload
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *;
  `;

  const values = [
    reading.sensor_id,
    reading.sample_time_ms,
    reading.flow_l_s,
    reading.turbidity_ntu,
    reading.tds_ppm,
    reading.ph_value,
    reading.classification ?? null,
    reading.leak_detected,
    reading.bad_water,
    reading.raw_payload || null,
  ];

  const result: QueryResult<SensorReading> = await pool.query(query, values);
  return result.rows[0];
}

// Get recent sensor readings
export async function getRecentReadings(
  limit: number = 500,
  offset: number = 0,
  sensorId?: string,
  liveOnly: boolean = false
): Promise<SensorReading[]> {
  let query = `
    SELECT * FROM sensor_readings
  `;

  const values: Array<string | number> = [];

  if (sensorId) {
    query += ` WHERE sensor_id = $1`;
    values.push(sensorId);
  } else if (liveOnly) {
    query += ` WHERE COALESCE((raw_payload->>'generated')::boolean, false) = false`;
  }

  if (sensorId) {
    if (liveOnly) {
      query += ` AND COALESCE((raw_payload->>'generated')::boolean, false) = false`;
    }

    query += ` ORDER BY recorded_at DESC LIMIT $2 OFFSET $3;`;
    values.push(limit, offset);
  } else {
    query += ` ORDER BY recorded_at DESC LIMIT $1 OFFSET $2;`;
    values.push(limit, offset);
  }

  const result: QueryResult<SensorReading> = await pool.query(query, values);
  return result.rows.reverse(); // Return in chronological order
}

// Get reading count
export async function getReadingCount(sensorId?: string, liveOnly: boolean = false): Promise<number> {
  let query = 'SELECT COUNT(*) FROM sensor_readings';
  const values: Array<string> = [];

  if (sensorId) {
    query += ' WHERE sensor_id = $1';
    values.push(sensorId);
    if (liveOnly) {
      query += ` AND COALESCE((raw_payload->>'generated')::boolean, false) = false`;
    }
  } else if (liveOnly) {
    query += ` WHERE COALESCE((raw_payload->>'generated')::boolean, false) = false`;
  }

  const result = await pool.query(query, values);
  return parseInt(result.rows[0].count, 10);
}

// Clear all readings
export async function clearReadings(): Promise<void> {
  try {
    await pool.query('TRUNCATE TABLE sensor_readings RESTART IDENTITY;');
    console.log('✅ All sensor readings cleared (TRUNCATE)');
    return;
  } catch (error) {
    // Some DB roles (e.g. app roles) may not have TRUNCATE privileges even if they can DELETE.
    const err = error as { code?: string; message?: string };
    if (err?.code === '42501') {
      await pool.query('DELETE FROM sensor_readings;');
      console.log('✅ All sensor readings cleared (DELETE fallback)');
      return;
    }

    throw error;
  }
}

// Close pool connection
export async function closeConnection(): Promise<void> {
  await pool.end();
  console.log('✅ Database connection closed');
}

export default pool;
