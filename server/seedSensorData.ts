import 'dotenv/config';
import { Pool } from 'pg';

type Scenario = {
  id: string;
  environment: string;
  pH: number;
  turbidity: number;
  flowRate: number;
  leakDetected: boolean;
  waterSafe: boolean;
  pHNoise: number;
  turbidityNoise: number;
  flowNoise: number;
};

type SeedOptions = {
  count: number;
  batchSize: number;
  clear: boolean;
  daysSpan: number;
  seed: number;
};

const deviceIds = ['arduino-node-01', 'arduino-node-02', 'arduino-node-03'];

const scenarios: Scenario[] = [
  {
    id: 'safe-baseline',
    environment: 'clean water, normal pressure',
    pH: 7.2,
    turbidity: 3480,
    flowRate: 1.1,
    leakDetected: false,
    waterSafe: true,
    pHNoise: 0.08,
    turbidityNoise: 35,
    flowNoise: 0.08,
  },
  {
    id: 'safe-low-flow',
    environment: 'clean water, reduced flow',
    pH: 7.0,
    turbidity: 3420,
    flowRate: 0.6,
    leakDetected: false,
    waterSafe: true,
    pHNoise: 0.1,
    turbidityNoise: 40,
    flowNoise: 0.05,
  },
  {
    id: 'quality-warning-acidic',
    environment: 'slightly acidic water',
    pH: 6.3,
    turbidity: 3360,
    flowRate: 1.0,
    leakDetected: false,
    waterSafe: false,
    pHNoise: 0.12,
    turbidityNoise: 45,
    flowNoise: 0.08,
  },
  {
    id: 'quality-warning-alkaline',
    environment: 'slightly alkaline water',
    pH: 8.8,
    turbidity: 3315,
    flowRate: 1.2,
    leakDetected: false,
    waterSafe: false,
    pHNoise: 0.12,
    turbidityNoise: 45,
    flowNoise: 0.08,
  },
  {
    id: 'dirty-water',
    environment: 'high sediment load',
    pH: 7.0,
    turbidity: 2960,
    flowRate: 1.2,
    leakDetected: false,
    waterSafe: false,
    pHNoise: 0.1,
    turbidityNoise: 55,
    flowNoise: 0.08,
  },
  {
    id: 'severely-dirty-water',
    environment: 'severe sediment contamination',
    pH: 6.8,
    turbidity: 2650,
    flowRate: 0.9,
    leakDetected: false,
    waterSafe: false,
    pHNoise: 0.12,
    turbidityNoise: 70,
    flowNoise: 0.06,
  },
  {
    id: 'leak-moderate',
    environment: 'pipe vibration, moderate leak',
    pH: 7.1,
    turbidity: 3390,
    flowRate: 3.4,
    leakDetected: true,
    waterSafe: false,
    pHNoise: 0.08,
    turbidityNoise: 35,
    flowNoise: 0.15,
  },
  {
    id: 'leak-severe',
    environment: 'burst pipe, high leak flow',
    pH: 7.2,
    turbidity: 3345,
    flowRate: 4.4,
    leakDetected: true,
    waterSafe: false,
    pHNoise: 0.08,
    turbidityNoise: 35,
    flowNoise: 0.2,
  },
  {
    id: 'mixed-risk',
    environment: 'dirty water with pressure spike',
    pH: 6.4,
    turbidity: 3090,
    flowRate: 3.1,
    leakDetected: true,
    waterSafe: false,
    pHNoise: 0.1,
    turbidityNoise: 50,
    flowNoise: 0.15,
  },
  {
    id: 'recovery',
    environment: 'system recovery after cleaning',
    pH: 7.4,
    turbidity: 3465,
    flowRate: 1.5,
    leakDetected: false,
    waterSafe: true,
    pHNoise: 0.08,
    turbidityNoise: 30,
    flowNoise: 0.08,
  },
  {
    id: 'high-flow-safe',
    environment: 'high demand, safe pressure',
    pH: 7.0,
    turbidity: 3435,
    flowRate: 2.4,
    leakDetected: false,
    waterSafe: true,
    pHNoise: 0.08,
    turbidityNoise: 35,
    flowNoise: 0.1,
  },
  {
    id: 'sensor-drift',
    environment: 'sensor drift and mild contamination',
    pH: 6.9,
    turbidity: 3210,
    flowRate: 1.7,
    leakDetected: false,
    waterSafe: false,
    pHNoise: 0.14,
    turbidityNoise: 60,
    flowNoise: 0.12,
  },
];

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

function parseArg(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const arg = process.argv.find(item => item.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : fallback;
}

function getConfigValue(name: string, fallback: string): string {
  const envName = `SEED_${name.replace(/([A-Z])/g, '_$1').toUpperCase()}`;
  return process.env[envName] ?? parseArg(name, fallback);
}

function parseBooleanArg(name: string, fallback: boolean): boolean {
  const prefix = `--${name}`;
  return process.argv.includes(prefix) ? true : fallback;
}

function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(prng: () => number, mean = 0, standardDeviation = 1): number {
  const u1 = Math.max(prng(), Number.EPSILON);
  const u2 = Math.max(prng(), Number.EPSILON);
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z0 * standardDeviation;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toFixedNumber(value: number, decimals: number): number {
  return Number.parseFloat(value.toFixed(decimals));
}

function getTurbidityClarity(rawTurbidity: number): number {
  return clamp(((rawTurbidity - 3000) / (3400 - 3000)) * 100, 0, 100);
}

function deriveWaterSafe(pH: number, turbidityClarity: number, leakDetected: boolean, flowRate: number): boolean {
  return !leakDetected && pH >= 6.5 && pH <= 8.5 && turbidityClarity >= 70 && flowRate <= 3.0;
}

function turbidityValueToNtu(rawTurbidity: number): number {
  const ntu = (3800 - rawTurbidity) / 200; // ~0..7
  return toFixedNumber(clamp(ntu, 0, 10), 2);
}

function deriveTdsPpm(prng: () => number, turbidityNtu: number, pH: number): number {
  const base = 140 + turbidityNtu * 45 + Math.abs(pH - 7.2) * 30;
  const noise = gaussian(prng, 0, 18);
  return Math.round(clamp(base + noise, 60, 650));
}

function deriveClassification(leakDetected: boolean, badWater: boolean): string {
  if (leakDetected) return 'LEAK_DETECTED';
  if (badWater) return 'BAD_WATER';
  return 'SAFE_WATER';
}

function buildScenario(index: number): Scenario {
  return scenarios[index % scenarios.length];
}

function buildInsertQuery(rowCount: number): string {
  const columns = [
    'sensor_id',
    'sample_time_ms',
    'recorded_at',
    'flow_l_s',
    'turbidity_ntu',
    'tds_ppm',
    'ph_value',
    'classification',
    'leak_detected',
    'bad_water',
    'raw_payload',
  ];

  const values: string[] = [];
  for (let i = 0; i < rowCount; i += 1) {
    const base = i * columns.length;
    const placeholders = columns.map((_, offset) => `$${base + offset + 1}`);
    values.push(`(${placeholders.join(', ')})`);
  }

  return `INSERT INTO sensor_readings (${columns.join(', ')}) VALUES ${values.join(', ')}`;
}

async function main(): Promise<void> {
  const options: SeedOptions = {
    count: Math.max(1, Number.parseInt(getConfigValue('count', '100000'), 10)),
    batchSize: Math.max(1, Number.parseInt(getConfigValue('batchSize', '1000'), 10)),
    clear: parseBooleanArg('clear', process.env.SEED_CLEAR === 'true'),
    daysSpan: Math.max(1, Number.parseInt(getConfigValue('daysSpan', '14'), 10)),
    seed: Number.parseInt(getConfigValue('seed', '20260409'), 10),
  };

  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required.');
  }

  const prng = mulberry32(options.seed);
  const client = await pool.connect();

  try {
    if (options.clear) {
      await client.query('DELETE FROM sensor_readings');
      console.log('Cleared existing sensor_readings rows.');
    }

    const startTime = Date.now() - options.daysSpan * 24 * 60 * 60 * 1000;
    const batchCount = Math.ceil(options.count / options.batchSize);

    await client.query('BEGIN');

    let inserted = 0;
    for (let batchIndex = 0; batchIndex < batchCount; batchIndex += 1) {
      const remaining = options.count - inserted;
      const currentBatchSize = Math.min(options.batchSize, remaining);
      const queryValues: Array<string | number | boolean | null | Record<string, unknown>> = [];

      for (let rowIndex = 0; rowIndex < currentBatchSize; rowIndex += 1) {
        const absoluteIndex = inserted + rowIndex;
        const scenario = buildScenario(absoluteIndex);
        const deviceId = deviceIds[absoluteIndex % deviceIds.length];
        const devicePhase = absoluteIndex % deviceIds.length;
        const timeOffsetMs = Math.floor((absoluteIndex / deviceIds.length) * 1200) + devicePhase * 250;
        const recordedAt = new Date(startTime + timeOffsetMs);
        const scenarioWave = Math.sin(absoluteIndex / 240) * 0.6 + Math.cos(absoluteIndex / 150) * 0.35;

        const pH = toFixedNumber(
          clamp(scenario.pH + gaussian(prng, 0, scenario.pHNoise) + scenarioWave * 0.2, 5.5, 9.5),
          2,
        );

        const turbidityValue = Math.round(
          clamp(scenario.turbidity + gaussian(prng, 0, scenario.turbidityNoise) + scenarioWave * 18, 2400, 3800),
        );

        const flowRate = toFixedNumber(
          clamp(scenario.flowRate + gaussian(prng, 0, scenario.flowNoise) + scenarioWave * 0.08, 0.2, 5.5),
          3,
        );

        const turbidityClarity = toFixedNumber(getTurbidityClarity(turbidityValue), 2);
        const leakDetected = scenario.leakDetected || flowRate > 3.0;
        const waterSafe = deriveWaterSafe(pH, turbidityClarity, leakDetected, flowRate);
        const badWater = !waterSafe;
        const turbidityNtu = turbidityValueToNtu(turbidityValue);
        const tdsPpm = deriveTdsPpm(prng, turbidityNtu, pH);
        const classification = deriveClassification(leakDetected, badWater);
        const sampleTimeMs = timeOffsetMs;

        const rawPayload = {
          generated: true,
          seed: options.seed,
          batchIndex,
          rowIndex,
          scenarioId: scenario.id,
          environment: scenario.environment,
          deviceId,
          target: {
            pH: scenario.pH,
            turbidity: scenario.turbidity,
            flowRate: scenario.flowRate,
          },
          measured: {
            pH,
            turbidityNtu,
            tdsPpm,
            flowLS: flowRate,
          },
        };

        queryValues.push(
          deviceId,
          sampleTimeMs,
          recordedAt.toISOString(),
          flowRate,
          turbidityNtu,
          tdsPpm,
          pH,
          classification,
          leakDetected,
          badWater,
          rawPayload,
        );
      }

      const query = buildInsertQuery(currentBatchSize);
      await client.query(query, queryValues);
      inserted += currentBatchSize;

      const percent = ((inserted / options.count) * 100).toFixed(1);
      console.log(`Inserted ${inserted}/${options.count} rows (${percent}%).`);
    }

    await client.query('COMMIT');

    const result = await client.query('SELECT COUNT(*)::int AS count FROM sensor_readings');
    console.log(`Done. Total rows in sensor_readings: ${result.rows[0].count}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

void main().catch(error => {
  console.error('Seed failed:', error);
  process.exitCode = 1;
});