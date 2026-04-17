import 'dotenv/config';
import { Pool } from 'pg';

type Scenario = {
  id: string;
  environment: string;
  pH: number;
  turbidityNTU: number;
  tdsPPM: number;
  flowLS: number;
  leakDetected: boolean;
  badWater: boolean;
  pHNoise: number;
  turbidityNoise: number;
  tdsNoise: number;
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
    turbidityNTU: 1.2,
    tdsPPM: 180,
    flowLS: 0.02,
    leakDetected: false,
    badWater: false,
    pHNoise: 0.08,
    turbidityNoise: 0.25,
    tdsNoise: 25,
    flowNoise: 0.08,
  },
  {
    id: 'safe-low-flow',
    environment: 'clean water, reduced flow',
    pH: 7.0,
    turbidityNTU: 1.6,
    tdsPPM: 200,
    flowLS: 0.01,
    leakDetected: false,
    badWater: false,
    pHNoise: 0.1,
    turbidityNoise: 0.3,
    tdsNoise: 30,
    flowNoise: 0.05,
  },
  {
    id: 'quality-warning-acidic',
    environment: 'slightly acidic water',
    pH: 6.3,
    turbidityNTU: 2.8,
    tdsPPM: 260,
    flowLS: 0.02,
    leakDetected: false,
    badWater: true,
    pHNoise: 0.12,
    turbidityNoise: 0.4,
    tdsNoise: 35,
    flowNoise: 0.08,
  },
  {
    id: 'quality-warning-alkaline',
    environment: 'slightly alkaline water',
    pH: 8.8,
    turbidityNTU: 2.6,
    tdsPPM: 240,
    flowLS: 0.02,
    leakDetected: false,
    badWater: true,
    pHNoise: 0.12,
    turbidityNoise: 0.4,
    tdsNoise: 35,
    flowNoise: 0.08,
  },
  {
    id: 'dirty-water',
    environment: 'high sediment load',
    pH: 7.0,
    turbidityNTU: 7.0,
    tdsPPM: 420,
    flowLS: 0.02,
    leakDetected: false,
    badWater: true,
    pHNoise: 0.1,
    turbidityNoise: 0.7,
    tdsNoise: 55,
    flowNoise: 0.08,
  },
  {
    id: 'severely-dirty-water',
    environment: 'severe sediment contamination',
    pH: 6.8,
    turbidityNTU: 12.5,
    tdsPPM: 650,
    flowLS: 0.02,
    leakDetected: false,
    badWater: true,
    pHNoise: 0.12,
    turbidityNoise: 1.1,
    tdsNoise: 85,
    flowNoise: 0.06,
  },
  {
    id: 'leak-moderate',
    environment: 'pipe vibration, moderate leak',
    pH: 7.1,
    turbidityNTU: 2.0,
    tdsPPM: 220,
    flowLS: 0.07,
    leakDetected: true,
    badWater: false,
    pHNoise: 0.08,
    turbidityNoise: 0.3,
    tdsNoise: 30,
    flowNoise: 0.15,
  },
  {
    id: 'leak-severe',
    environment: 'burst pipe, high leak flow',
    pH: 7.2,
    turbidityNTU: 2.3,
    tdsPPM: 230,
    flowLS: 0.12,
    leakDetected: true,
    badWater: false,
    pHNoise: 0.08,
    turbidityNoise: 0.3,
    tdsNoise: 30,
    flowNoise: 0.2,
  },
  {
    id: 'mixed-risk',
    environment: 'dirty water with pressure spike',
    pH: 6.4,
    turbidityNTU: 8.2,
    tdsPPM: 700,
    flowLS: 0.09,
    leakDetected: true,
    badWater: true,
    pHNoise: 0.1,
    turbidityNoise: 0.8,
    tdsNoise: 90,
    flowNoise: 0.15,
  },
  {
    id: 'recovery',
    environment: 'system recovery after cleaning',
    pH: 7.4,
    turbidityNTU: 1.0,
    tdsPPM: 160,
    flowLS: 0.03,
    leakDetected: false,
    badWater: false,
    pHNoise: 0.08,
    turbidityNoise: 0.25,
    tdsNoise: 25,
    flowNoise: 0.08,
  },
  {
    id: 'high-flow-safe',
    environment: 'high demand, safe pressure',
    pH: 7.0,
    turbidityNTU: 1.5,
    tdsPPM: 210,
    flowLS: 0.045,
    leakDetected: false,
    badWater: false,
    pHNoise: 0.08,
    turbidityNoise: 0.3,
    tdsNoise: 30,
    flowNoise: 0.1,
  },
  {
    id: 'sensor-drift',
    environment: 'sensor drift and mild contamination',
    pH: 6.9,
    turbidityNTU: 4.8,
    tdsPPM: 520,
    flowLS: 0.03,
    leakDetected: false,
    badWater: true,
    pHNoise: 0.14,
    turbidityNoise: 0.9,
    tdsNoise: 70,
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

function deriveBadWater(pH: number, turbidityNTU: number, tdsPPM: number): boolean {
  return pH < 6.5 || pH > 8.5 || turbidityNTU > 5 || tdsPPM > 500;
}

function deriveLeakDetected(flowLS: number): boolean {
  return flowLS > 0.05;
}

function classify(badWater: boolean, leakDetected: boolean): string {
  if (!badWater && !leakDetected) return 'SAFE_WATER';
  if (badWater && !leakDetected) return 'BAD_WATER';
  if (!badWater && leakDetected) return 'LEAK_DETECTED';
  return 'CRITICAL_CONDITION';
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

        const turbidityNTU = toFixedNumber(
          clamp(scenario.turbidityNTU + gaussian(prng, 0, scenario.turbidityNoise) + scenarioWave * 0.25, 0, 25),
          2,
        );

        const tdsPPM = Math.round(
          clamp(scenario.tdsPPM + gaussian(prng, 0, scenario.tdsNoise) + scenarioWave * 25, 20, 1800),
        );

        const flowLS = toFixedNumber(
          clamp(scenario.flowLS + gaussian(prng, 0, scenario.flowNoise) + scenarioWave * 0.004, 0.0, 0.2),
          4,
        );

        const leakDetected = scenario.leakDetected || deriveLeakDetected(flowLS);
        const badWater = scenario.badWater || deriveBadWater(pH, turbidityNTU, tdsPPM);
        const classification = classify(badWater, leakDetected);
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
            turbidityNTU: scenario.turbidityNTU,
            tdsPPM: scenario.tdsPPM,
            flowLS: scenario.flowLS,
          },
          measured: {
            pH,
            turbidityNTU,
            tdsPPM,
            flowLS,
            classification,
          },
          firmwareJson: {
            timestamp: sampleTimeMs,
            flow: flowLS,
            turbidityNTU,
            pH,
            TDS: tdsPPM,
            classification,
            leak: leakDetected,
            badWater,
          },
        };

        queryValues.push(
          deviceId,
          sampleTimeMs,
          recordedAt.toISOString(),
          flowLS,
          turbidityNTU,
          tdsPPM,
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