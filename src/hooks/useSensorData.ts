import { useState, useEffect, useCallback } from 'react';
import { SensorReading, generateReading, generateHistoricalData } from '@/lib/sensorData';

export function useSensorData(intervalMs: number = 3000) {
  const [currentReading, setCurrentReading] = useState<SensorReading>(() => ({
    ...generateReading(),
    id: 'current',
  }));
  const [history, setHistory] = useState<SensorReading[]>(() => generateHistoricalData(24));
  const [alerts, setAlerts] = useState<SensorReading[]>([]);

  useEffect(() => {
    const interval = setInterval(() => {
      const reading: SensorReading = { ...generateReading(), id: `r-${Date.now()}` };
      setCurrentReading(reading);
      setHistory(prev => [...prev.slice(-200), reading]);
      if (reading.aiPrediction !== 'safe') {
        setAlerts(prev => [reading, ...prev].slice(0, 20));
      }
    }, intervalMs);
    return () => clearInterval(interval);
  }, [intervalMs]);

  const dismissAlert = useCallback((id: string) => {
    setAlerts(prev => prev.filter(a => a.id !== id));
  }, []);

  return { currentReading, history, alerts, dismissAlert };
}
