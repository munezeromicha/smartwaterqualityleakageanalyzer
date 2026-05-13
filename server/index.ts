import 'dotenv/config';
import express, { Request, Response, RequestHandler } from 'express';
import cors from 'cors';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { z } from 'zod';
import {
  testConnection,
  saveSensorReading,
  getRecentReadings,
  getReadingCount,
  clearReadings,
  closeConnection,
} from './db';
import { SensorReading, ApiResponse } from './types';

const app = express();
const PORT = process.env.BACKEND_PORT || 4000;
const analysisReportPath = path.resolve(process.cwd(), 'server', 'analysis', 'report.latest.json');
const analysisScriptPath = path.resolve(process.cwd(), 'server', 'analysis', 'analyze.py');
let analysisRunning = false;

// Middleware
app.use(cors());
app.use(express.json());

// Zod validation schema for sensor readings
const SensorReadingSchema = z.object({
  sensor_id: z.string().min(1),
  sample_time_ms: z.number().int(),
  flow_l_s: z.number(),
  turbidity_ntu: z.number(),
  tds_ppm: z.number(),
  ph_value: z.number(),
  classification: z.string().optional().nullable(),
  leak_detected: z.boolean(),
  bad_water: z.boolean(),
  raw_payload: z.record(z.any()).optional(),
});

// Health check endpoint
app.get('/health', async (req: Request, res: Response<ApiResponse<{ status: string }>>) => {
  const isConnected = await testConnection();
  res.json({
    success: isConnected,
    data: { status: isConnected ? 'connected' : 'disconnected' },
  });
});

// POST /api/readings - Save a sensor reading
app.post('/api/readings', async (req: Request, res: Response<ApiResponse<SensorReading>>) => {
  try {
    const validated = SensorReadingSchema.parse(req.body);
    const saved = await saveSensorReading(validated);
    res.status(201).json({
      success: true,
      data: saved,
      message: 'Sensor reading saved successfully',
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        error: 'Validation error',
        message: error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
      });
    } else {
      console.error('Error saving reading:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to save reading',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
});

// GET /api/readings - Get recent readings
type ReadingsQuery = { limit?: string; offset?: string; sensor_id?: string; live_only?: string };

const getReadingsHandler: RequestHandler<Record<string, never>, ApiResponse<SensorReading[]>, Record<string, never>, ReadingsQuery> = async (
  req,
  res
) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit, 10) : 500;
      const offset = req.query.offset ? parseInt(req.query.offset, 10) : 0;
      const sensorId = req.query.sensor_id;
      const liveOnly = req.query.live_only === '1' || req.query.live_only === 'true';

      if (limit < 1 || limit > 100000) {
        res.status(400).json({
          success: false,
          error: 'Invalid limit',
          message: 'Limit must be between 1 and 100000',
        });
        return;
      }

      if (!Number.isFinite(offset) || offset < 0 || offset > 2000000) {
        res.status(400).json({
          success: false,
          error: 'Invalid offset',
          message: 'Offset must be a non-negative integer',
        });
        return;
      }

      const readings = await getRecentReadings(limit, offset, sensorId, liveOnly);
      res.json({
        success: true,
        data: readings,
        message: `Retrieved ${readings.length} readings`,
      });
    } catch (error) {
      console.error('Error fetching readings:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch readings',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

app.get('/api/readings', getReadingsHandler);

// GET /api/readings/count - Get reading count
type ReadingsCountQuery = { sensor_id?: string; live_only?: string };

const getReadingsCountHandler: RequestHandler<
  Record<string, never>,
  ApiResponse<{ count: number }>,
  Record<string, never>,
  ReadingsCountQuery
> = async (req, res) => {
    try {
      const sensorId = req.query.sensor_id;
      const liveOnly = req.query.live_only === '1' || req.query.live_only === 'true';
      const count = await getReadingCount(sensorId, liveOnly);
      res.json({
        success: true,
        data: { count },
      });
    } catch (error) {
      console.error('Error getting count:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get count',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

app.get('/api/readings/count', getReadingsCountHandler);

// DELETE /api/readings - Clear all readings
app.delete('/api/readings', async (req: Request, res: Response<ApiResponse<null>>) => {
  try {
    await clearReadings();
    res.json({
      success: true,
      message: 'All readings cleared',
    });
  } catch (error) {
    console.error('Error clearing readings:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to clear readings',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

// =========================
// Python analysis integration (backend implementation)
// =========================

// GET /api/analysis/latest - return last generated Python analysis report (if available)
app.get('/api/analysis/latest', async (req: Request, res: Response<ApiResponse<Record<string, unknown>>>) => {
  try {
    const raw = await fs.readFile(analysisReportPath, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    res.json({ success: true, data: parsed });
  } catch (error) {
    res.status(404).json({
      success: false,
      error: 'No analysis report found',
      message:
        'Run the Python analysis first (server/analysis/analyze.py) to generate server/analysis/report.latest.json.',
    });
  }
});

// POST /api/analysis/run - run Python analysis now (writes report.latest.json)
app.post('/api/analysis/run', async (req: Request, res: Response<ApiResponse<{ started: boolean; running: boolean; exitCode?: number }>>) => {
  try {
    if (analysisRunning) {
      res.status(202).json({
        success: true,
        data: { started: false, running: true },
        message: 'Analysis is already running',
      });
      return;
    }

    analysisRunning = true;

    const pythonCmd = process.env.PYTHON_ANALYSIS_CMD || 'python';
    const child = spawn(pythonCmd, [analysisScriptPath], {
      cwd: process.cwd(),
      env: process.env,
    });

    child.stdout.on('data', (buf) => {
      const text = buf.toString('utf8');
      if (text.trim()) console.log(`[analysis] ${text.trimEnd()}`);
    });

    child.stderr.on('data', (buf) => {
      const text = buf.toString('utf8');
      if (text.trim()) console.error(`[analysis] ${text.trimEnd()}`);
    });

    child.on('close', (code) => {
      analysisRunning = false;
      console.log(`[analysis] Finished with exit code ${code ?? -1}`);
    });

    res.status(202).json({
      success: true,
      data: { started: true, running: true },
      message: 'Analysis started',
    });
  } catch (error) {
    analysisRunning = false;
    res.status(500).json({
      success: false,
      error: 'Failed to start analysis',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

console.log('✅ Analysis run endpoint enabled at POST /api/analysis/run');

// Start server
const server = app.listen(PORT, async () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  const isConnected = await testConnection();
  if (!isConnected) {
    console.error('⚠️  Could not connect to database. Check your DATABASE_URL in .env');
  }
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully...');
  server.close(async () => {
    await closeConnection();
    process.exit(0);
  });
});
