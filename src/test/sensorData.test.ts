import { describe, expect, it } from 'vitest';
import {
  CALIBRATION,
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
Sample Time (ms): 12345
Flow Rate (L/min): 2.4
Turbidity Value: 3385
pH Value: 7.12
--------------------------`;

    const reading = parseArduinoReading(block);

    expect(reading).not.toBeNull();
    expect(reading?.sourceId).toBe('arduino-node-01');
    expect(reading?.flowRate).toBeCloseTo(2.4, 2);
    expect(reading?.turbidity).toBe(3385);
    expect(reading?.pH).toBeCloseTo(7.12, 2);
  });

  it('parses turbidity percent format from Arduino output', () => {
    const block = `Flow Rate (L/min): 1.1
Turbidity (% Clean): 84
pH Value: 7.35`;

    const reading = parseArduinoReading(block);

    expect(reading).not.toBeNull();
    expect(reading?.flowRate).toBeCloseTo(1.1, 2);
    expect(reading?.pH).toBeCloseTo(7.35, 2);
    expect(reading?.turbidity).toBeGreaterThan(3000);
  });

  it('parses JSON payload line from Arduino output', () => {
    const payload = '{"timestamp":12000,"flow":2.2,"turbidity":79.5,"pH":6.9,"leak":false,"badWater":false}';
    const reading = parseArduinoReading(payload);

    expect(reading).not.toBeNull();
    expect(reading?.flowRate).toBeCloseTo(2.2, 2);
    expect(reading?.waterStatus).toBe('safe');
  });

  it('marks high flow as a leak and closes the valve', () => {
    const reading = createSensorReading({
      pH: 7.1,
      turbidity: 3390,
      flowRate: 3.4,
      sourceId: 'arduino-node-01',
    });

    expect(reading.leakDetected).toBe(true);
    expect(reading.valveStatus).toBe('closed');
    expect(reading.waterStatus).toBe('warning');
  });

  it('normalizes values to a shared 0-100 chart scale', () => {
    const reading = createSensorReading({
      pH: 6.8,
      turbidity: CALIBRATION.turbidity.cleanReference,
      flowRate: 1.2,
      sourceId: 'arduino-node-01',
    });

    const chart = getNormalizedChartSeries(reading);

    expect(chart.pHScore).toBe(100);
    expect(chart.turbidityClarity).toBe(100);
    expect(chart.flowSafety).toBeGreaterThan(0);
    expect(chart.flowSafety).toBeLessThanOrEqual(100);
    expect(chart.compositeHealth).toBeGreaterThanOrEqual(0);
    expect(chart.compositeHealth).toBeLessThanOrEqual(100);
  });

  it('classifies and summarizes multi-sensor windows', () => {
    const readings = [
      createSensorReading({ pH: 7.2, turbidity: 3400, flowRate: 1.1 }),
      createSensorReading({ pH: 6.4, turbidity: 2990, flowRate: 1.3 }),
      createSensorReading({ pH: 7.0, turbidity: 3200, flowRate: 3.4 }),
      createSensorReading({ pH: 9.2, turbidity: 2800, flowRate: 3.6 }),
    ];

    const summary = getSensorClassificationSummary(readings);
    const corr = getSensorCorrelationSummary(readings);

    expect(summary.riskIndex).toBeGreaterThan(0);
    expect(summary.distribution.safe + summary.distribution['quality-warning'] + summary.distribution['quality-danger'] + summary.distribution['leak-warning'] + summary.distribution.critical).toBe(readings.length);
    expect(corr.sampleSize).toBe(readings.length);
    expect(corr.pHVsFlowRate).toBeGreaterThanOrEqual(-1);
    expect(corr.pHVsFlowRate).toBeLessThanOrEqual(1);

    const label = classifySensorReading(readings[readings.length - 1]);
    expect(['safe', 'quality-warning', 'quality-danger', 'leak-warning', 'critical']).toContain(label);
  });
});
