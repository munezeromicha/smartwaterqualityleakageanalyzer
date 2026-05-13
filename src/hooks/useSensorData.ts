import { useCallback, useEffect, useRef, useState } from 'react';
import { buildAlerts, parseArduinoReading, SensorAlert, SensorReading } from '@/lib/sensorData';
import {
  clearSensorReadings,
  loadRecentSensorReadings,
  saveSensorReading,
} from '@/lib/sensorDatabase';
import {
  saveSensorReadingToBackend,
  fetchRecentReadingsFromBackend,
  clearReadingsFromBackend,
  getReadingCountFromBackend,
} from '@/integrations/backend/api';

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

  const mergeReadings = useCallback((previous: SensorReading[], incoming: SensorReading[], max = 5000) => {
    if (incoming.length === 0) return previous;

    const byId = new Map<string, SensorReading>();
    for (const reading of previous) {
      byId.set(reading.id, reading);
    }
    for (const reading of incoming) {
      byId.set(reading.id, reading);
    }

    const merged = Array.from(byId.values()).sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return merged.length > max ? merged.slice(-max) : merged;
  }, []);

  useEffect(() => {
    setSupported(typeof navigator !== 'undefined' && 'serial' in navigator);
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        // Try to fetch from backend API first
        // Prefer the backend database as the primary source for history/graphing.
        let storedReadings = await fetchRecentReadingsFromBackend(10000);

        // If backend returns no data, fall back to IndexedDB
        if (storedReadings.length === 0) {
          storedReadings = await loadRecentSensorReadings(500);
        }

        if (cancelled) {
          return;
        }

        setHistory(storedReadings);
        setCurrentReading(storedReadings.at(-1) ?? null);

        const backendCount = await getReadingCountFromBackend();
        setRecordCount(backendCount > 0 ? backendCount : storedReadings.length);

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

  const refreshFromBackend = useCallback(async (limit: number = 200) => {
    const storedReadings = await fetchRecentReadingsFromBackend(Math.min(10000, Math.max(1, limit)));
    if (storedReadings.length === 0) {
      return;
    }

    setHistory((previous) => {
      const merged = mergeReadings(previous, storedReadings, 5000);
      setCurrentReading(merged.at(-1) ?? null);
      return merged;
    });

    const backendCount = await getReadingCountFromBackend();
    setRecordCount(backendCount > 0 ? backendCount : storedReadings.length);

    const loadedAlerts = storedReadings.flatMap(r => buildAlerts(r));
    setAlerts(loadedAlerts.slice(-20).reverse());
  }, [mergeReadings]);

  const pushReading = useCallback(
    (reading: SensorReading) => {
      void (async () => {
        setError(null);

        try {
          // Requirement: ensure live readings are stored in DB BEFORE displaying them.
          // Persist first, then refresh UI from the DB so latest + history are consistent.
          const saved = await saveSensorReadingToBackend(reading);
          await refreshFromBackend(500);

          // Optional local cache (fallback/UX) after DB write succeeded.
          await saveSensorReading(saved);
        } catch (persistError) {
          setError(persistError instanceof Error ? persistError.message : 'Unable to persist sensor reading to the backend database.');
        }
      })();
    },
    [refreshFromBackend]
  );

  // Poll backend so the dashboard always shows the latest stored data (plus older history for change comparisons).
  useEffect(() => {
    let cancelled = false;
    const intervalMs = connected ? 3000 : 10000;

    const tick = async () => {
      try {
        await refreshFromBackend(500);
      } catch {
        // Ignore polling errors; UI already shows an error for live-stream failures.
      }
    };

    void tick();
    const handle = window.setInterval(() => {
      if (!cancelled) void tick();
    }, intervalMs);

    return () => {
      cancelled = true;
      window.clearInterval(handle);
    };
  }, [connected, refreshFromBackend]);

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
    // Drop the live tail so downstream UI (e.g. pipeline) does not keep “running” on a stale reading.
    setCurrentReading(null);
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

              if (blockActive) {
                blockLines.push(line);
                // The current firmware emits the JSON payload but does not emit an explicit end marker.
                // Commit as soon as we see a JSON object line.
                if (line.startsWith('{') && line.endsWith('}')) {
                  commitBlock();
                  blockActive = false;
                  blockLines = [];
                }
                continue;
              }

              // Fallback parser for boards that don't emit the start/end markers reliably.
              if (
                /(?:Sensor ID|Device ID|Flow \(L\/s\)|Flow Rate \(L\/min\)|Turbidity \(NTU\)|Turbidity Value|TDS \(ppm\)|pH:|pH Value):/i.test(line) ||
                (line.startsWith('{') && line.endsWith('}'))
              ) {
                looseLines.push(line);

                if (looseLines.length > 16) {
                  looseLines = looseLines.slice(-16);
                }

                if (/(?:pH:|pH Value):/i.test(line) || (line.startsWith('{') && line.endsWith('}'))) {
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
