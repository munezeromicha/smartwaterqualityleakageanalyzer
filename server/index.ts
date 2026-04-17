import 'dotenv/config';
import express, { Request, Response } from 'express';
import cors from 'cors';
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
app.get(
  '/api/readings',
  async (
    req: Request<Record<string, never>, Record<string, never>, Record<string, never>, { limit?: string; offset?: string; sensor_id?: string }>,
    res: Response<ApiResponse<SensorReading[]>>
  ) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit, 10) : 500;
      const offset = req.query.offset ? parseInt(req.query.offset, 10) : 0;
      const sensorId = req.query.sensor_id;

      if (limit < 1 || limit > 10000) {
        res.status(400).json({
          success: false,
          error: 'Invalid limit',
          message: 'Limit must be between 1 and 10000',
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

      const readings = await getRecentReadings(limit, offset, sensorId);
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
  }
);

// GET /api/readings/count - Get reading count
app.get(
  '/api/readings/count',
  async (
    req: Request<Record<string, never>, Record<string, never>, Record<string, never>, { sensor_id?: string }>,
    res: Response<ApiResponse<{ count: number }>>
  ) => {
    try {
      const sensorId = req.query.sensor_id;
      const count = await getReadingCount(sensorId);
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
  }
);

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
