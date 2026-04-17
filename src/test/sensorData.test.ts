import { describe, expect, it } from 'vitest';
import {
  classifySensorReading,
  createSensorReading,
  getSensorClassificationSummary,
  getSensorCorrelationSummary,
  getNormalizedChartSeries,
  parseArduinoReading,
} from '@/lib/sensorData';

describe('sensorData', () => {
  it('parses the Arduino serial block into a reading', () => {
    const block = `------ SENSOR DATA ------
Sensor ID: arduino-node-01
Time: 12345
Flow (L/s): 0.024
pH: 7.12
Turbidity (NTU): 2.50
TDS (ppm): 180
Classification: SAFE_WATER
{"timestamp":12345,"flow":0.024,"turbidityNTU":2.5,"pH":7.12,"TDS":180,"classification":"SAFE_WATER","leak":false,"badWater":false}`;

    const reading = parseArduinoReading(block);

    expect(reading).not.toBeNull();
    expect(reading?.sourceId).toBe('arduino-node-01');
    expect(reading?.flowLS).toBeCloseTo(0.024, 3);
    expect(reading?.turbidityNTU).toBeCloseTo(2.5, 2);
    expect(reading?.tdsPPM).toBeCloseTo(180, 0);
    expect(reading?.pH).toBeCloseTo(7.12, 2);
  });

  it('parses JSON payload line from Arduino output', () => {
    const payload =
      '{"timestamp":12000,"flow":0.041,"turbidityNTU":6.2,"pH":6.9,"TDS":540,"classification":"BAD_WATER","leak":false,"badWater":true}';
    const reading = parseArduinoReading(payload);

    expect(reading).not.toBeNull();
    expect(reading?.flowLS).toBeCloseTo(0.041, 3);
    expect(reading?.waterStatus).toBe('danger');
    expect(reading?.firmwareClassification).toBe('BAD_WATER');
  });

  it('marks high flow as a leak and closes the valve', () => {
    const reading = createSensorReading({
      pH: 7.1,
      turbidityNTU: 2.2,
      tdsPPM: 210,
      flowLS: 0.06,
      sourceId: 'arduino-node-01',
    });

    expect(reading.leakDetected).toBe(true);
    expect(reading.valveStatus).toBe('closed');
    expect(reading.waterStatus).toBe('safe');
  });

  it('normalizes values to a shared 0-100 chart scale', () => {
    const reading = createSensorReading({
      pH: 6.8,
      turbidityNTU: 0.9,
      tdsPPM: 120,
      flowLS: 0.02,
      sourceId: 'arduino-node-01',
    });

    const chart = getNormalizedChartSeries(reading);

    expect(chart.pHScore).toBe(100);
    expect(chart.turbidityClarity).toBe(100);
    expect(chart.tdsSafety).toBe(100);
    expect(chart.flowSafety).toBe(100);
    expect(chart.compositeHealth).toBeGreaterThanOrEqual(0);
    expect(chart.compositeHealth).toBeLessThanOrEqual(100);
  });

  it('classifies and summarizes multi-sensor windows', () => {
    const readings = [
      createSensorReading({ pH: 7.2, turbidityNTU: 1.1, tdsPPM: 180, flowLS: 0.01 }),
      createSensorReading({ pH: 6.4, turbidityNTU: 3.2, tdsPPM: 220, flowLS: 0.02 }),
      createSensorReading({ pH: 7.0, turbidityNTU: 2.0, tdsPPM: 240, flowLS: 0.06 }),
      createSensorReading({ pH: 9.2, turbidityNTU: 7.8, tdsPPM: 900, flowLS: 0.08 }),
    ];

    const summary = getSensorClassificationSummary(readings);
    const corr = getSensorCorrelationSummary(readings);

    expect(summary.riskIndex).toBeGreaterThan(0);
    expect(
      summary.distribution.SAFE_WATER +
        summary.distribution.BAD_WATER +
        summary.distribution.LEAK_DETECTED +
        summary.distribution.CRITICAL_CONDITION,
    ).toBe(readings.length);
    expect(corr.sampleSize).toBe(readings.length);
    expect(corr.flowVsTDS).toBeGreaterThanOrEqual(-1);
    expect(corr.flowVsTDS).toBeLessThanOrEqual(1);

    const label = classifySensorReading(readings[readings.length - 1]);
    expect(['SAFE_WATER', 'BAD_WATER', 'LEAK_DETECTED', 'CRITICAL_CONDITION']).toContain(label);
  });
});
