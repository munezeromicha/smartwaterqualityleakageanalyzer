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
      flow_rate_l_min,
      turbidity_value,
      turbidity_clarity_percent,
      ph_value,
      leak_detected,
      water_safe,
      raw_payload
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING *;
  `;

  const values = [
    reading.sensor_id,
    reading.sample_time_ms,
    reading.flow_rate_l_min,
    reading.turbidity_value,
    reading.turbidity_clarity_percent,
    reading.ph_value,
    reading.leak_detected,
    reading.water_safe,
    reading.raw_payload || null,
  ];

  const result: QueryResult<SensorReading> = await pool.query(query, values);
  return result.rows[0];
}

// Get recent sensor readings
export async function getRecentReadings(limit: number = 500, sensorId?: string): Promise<SensorReading[]> {
  let query = `
    SELECT * FROM sensor_readings
  `;

  const values: any[] = [];

  if (sensorId) {
    query += ` WHERE sensor_id = $1`;
    values.push(sensorId);
  }

  query += ` ORDER BY recorded_at DESC LIMIT $${sensorId ? 2 : 1};`;
  if (!sensorId) values.push(limit);
  else values.push(limit);

  const result: QueryResult<SensorReading> = await pool.query(query, values);
  return result.rows.reverse(); // Return in chronological order
}

// Get reading count
export async function getReadingCount(sensorId?: string): Promise<number> {
  let query = 'SELECT COUNT(*) FROM sensor_readings';
  const values: any[] = [];

  if (sensorId) {
    query += ' WHERE sensor_id = $1';
    values.push(sensorId);
  }

  const result = await pool.query(query, values);
  return parseInt(result.rows[0].count, 10);
}

// Clear all readings
export async function clearReadings(): Promise<void> {
  await pool.query('DELETE FROM sensor_readings;');
  console.log('✅ All sensor readings cleared');
}

// Close pool connection
export async function closeConnection(): Promise<void> {
  await pool.end();
  console.log('✅ Database connection closed');
}

export default pool;
