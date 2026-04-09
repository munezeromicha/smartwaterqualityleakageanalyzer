import { useCallback, useEffect, useRef, useState } from 'react';
import { buildAlerts, parseArduinoReading, SensorAlert, SensorReading } from '@/lib/sensorData';
import {
  clearSensorReadings,
  getSensorReadingCount,
  loadRecentSensorReadings,
  saveSensorReading,
} from '@/lib/sensorDatabase';
import { saveSensorReadingToBackend, fetchRecentReadingsFromBackend, clearReadingsFromBackend } from '@/integrations/backend/api';

type SerialPortLike = {
  readable: ReadableStream<Uint8Array> | null;
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
};

type SerialNavigator = Navigator & {
  serial?: {
    requestPort: () => Promise<SerialPortLike>;
  };
};

const SENSOR_START_MARKER = '------ SENSOR DATA ------';
const SENSOR_END_MARKER = '--------------------------';

export function useSensorData() {
  const [currentReading, setCurrentReading] = useState<SensorReading | null>(null);
  const [history, setHistory] = useState<SensorReading[]>([]);
  const [alerts, setAlerts] = useState<SensorAlert[]>([]);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [supported, setSupported] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recordCount, setRecordCount] = useState(0);
  const [loadingStoredData, setLoadingStoredData] = useState(true);

  const portRef = useRef<SerialPortLike | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<string> | null>(null);
  const signatureRef = useRef('');

  useEffect(() => {
    setSupported(typeof navigator !== 'undefined' && 'serial' in navigator);
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        // Try to fetch from backend API first
        let storedReadings = await fetchRecentReadingsFromBackend(500);

        // If backend returns no data, fall back to IndexedDB
        if (storedReadings.length === 0) {
          storedReadings = await loadRecentSensorReadings(500);
        }

        if (cancelled) {
          return;
        }

        setHistory(storedReadings);
        setCurrentReading(storedReadings.at(-1) ?? null);
        setRecordCount(await getSensorReadingCount());

        const loadedAlerts = storedReadings.flatMap(reading => buildAlerts(reading));
        setAlerts(loadedAlerts.slice(-20).reverse());
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load stored sensor data.');
        }
      } finally {
        if (!cancelled) {
          setLoadingStoredData(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const pushReading = useCallback((reading: SensorReading) => {
    setCurrentReading(reading);
    setHistory(previous => [...previous, reading].slice(-200));
    setRecordCount(previous => previous + 1);

    const newAlerts = buildAlerts(reading);
    const signature = newAlerts.map(alert => `${alert.kind}:${alert.severity}`).join('|');

    if (signature && signature !== signatureRef.current) {
      signatureRef.current = signature;
      setAlerts(previous => [...newAlerts, ...previous].slice(0, 20));
    } else if (!signature) {
      signatureRef.current = '';
    }

    // Save to local IndexedDB
    void saveSensorReading(reading).catch(storageError => {
      setError(storageError instanceof Error ? storageError.message : 'Unable to store the sensor reading.');
    });

    // Save to backend API (non-blocking)
    void saveSensorReadingToBackend(reading);
  }, []);

  const disconnect = useCallback(async () => {
    try {
      await readerRef.current?.cancel();
    } catch {
      // Ignore cancellation errors when the stream is already closed.
    }

    readerRef.current = null;

    try {
      await portRef.current?.close();
    } catch {
      // Ignore close errors so disconnect still completes cleanly.
    }

    portRef.current = null;
    setConnected(false);
  }, []);

  const connect = useCallback(async () => {
    const serial = (navigator as SerialNavigator).serial;

    if (!serial) {
      setSupported(false);
      setError('Web Serial is not supported in this browser. Use Chrome or Edge over localhost or HTTPS.');
      return;
    }

    if (connecting || connected) {
      return;
    }

    setConnecting(true);
    setError(null);

    try {
      const port = await serial.requestPort();
      await port.open({ baudRate: 115200 });
      portRef.current = port;
      setConnected(true);

      const readable = port.readable;
      if (!readable) {
        throw new Error('Arduino serial port is not readable.');
      }

      const textDecoder = new TextDecoderStream();
      const readablePipe = readable.pipeTo(textDecoder.writable);
      const reader = textDecoder.readable.getReader();
      readerRef.current = reader;

      let buffer = '';
      let blockActive = false;
      let blockLines: string[] = [];
      let looseLines: string[] = [];

      const commitBlock = () => {
        const reading = parseArduinoReading(blockLines.join('\n'));
        if (reading) {
          pushReading(reading);
        }
      };

      const commitLoose = () => {
        const reading = parseArduinoReading(looseLines.join('\n'));
        if (reading) {
          pushReading(reading);
          looseLines = [];
        }
      };

      void (async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) {
              break;
            }

            buffer += value;

            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() ?? '';

            for (const rawLine of lines) {
              const line = rawLine.trim();

              if (!line) {
                continue;
              }

              if (line.includes(SENSOR_START_MARKER)) {
                blockActive = true;
                blockLines = [];
                looseLines = [];
                continue;
              }

              if (line.includes(SENSOR_END_MARKER)) {
                if (blockLines.length > 0) {
                  commitBlock();
                }
                blockActive = false;
                blockLines = [];
                looseLines = [];
                continue;
              }

              if (blockActive) {
                blockLines.push(line);
                continue;
              }

              // Fallback parser for boards that don't emit the start/end markers reliably.
              if (/(?:Sensor ID|Device ID|Flow Rate \(L\/min\)|Turbidity Value|Turbidity \(%\s*Clean\)|pH Value):/i.test(line) || (line.startsWith('{') && line.endsWith('}'))) {
                looseLines.push(line);

                if (looseLines.length > 16) {
                  looseLines = looseLines.slice(-16);
                }

                if (/pH Value:/i.test(line) || (line.startsWith('{') && line.endsWith('}'))) {
                  commitLoose();
                }
              }
            }
          }
        } catch (streamError) {
          if (streamError instanceof Error && streamError.name !== 'AbortError') {
            setError(streamError.message);
          }
        } finally {
          reader.releaseLock();
          await readablePipe.catch(() => undefined);
        }
      })();
    } catch (connectError) {
      setConnected(false);
      setError(connectError instanceof Error ? connectError.message : 'Failed to connect to the Arduino serial port.');
      await disconnect();
    } finally {
      setConnecting(false);
    }
  }, [connected, connecting, disconnect, pushReading]);

  const dismissAlert = useCallback((id: string) => {
    setAlerts(previous => previous.filter(alert => alert.id !== id));
  }, []);

  const clearHistory = useCallback(async () => {
    await clearSensorReadings();
    await clearReadingsFromBackend();
    setCurrentReading(null);
    setHistory([]);
    setAlerts([]);
    setRecordCount(0);
    signatureRef.current = '';
  }, []);

  useEffect(() => {
    return () => {
      void disconnect();
    };
  }, [disconnect]);

  return {
    currentReading,
    history,
    alerts,
    connected,
    connecting,
    supported,
    error,
    recordCount,
    loadingStoredData,
    connect,
    disconnect,
    dismissAlert,
    clearHistory,
  };
}
