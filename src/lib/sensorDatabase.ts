import { SensorReading } from '@/lib/sensorData';

type StoredSensorReading = Omit<SensorReading, 'timestamp'> & {
  timestamp: string;
};

const DB_NAME = 'aquaguard-sensor-db';
const DB_VERSION = 1;
const STORE_NAME = 'sensor_readings';
const MAX_STORED_RECORDS = 100000;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('timestamp', 'timestamp', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Unable to open the local sensor database.'));
    });
  }

  return dbPromise;
}

function toStoredReading(reading: SensorReading): StoredSensorReading {
  return {
    ...reading,
    timestamp: reading.timestamp.toISOString(),
  };
}

function fromStoredReading(reading: StoredSensorReading): SensorReading {
  return {
    ...reading,
    timestamp: new Date(reading.timestamp),
  };
}

async function trimToLimit(db: IDBDatabase): Promise<void> {
  const count = await countStoredReadings(db);
  if (count <= MAX_STORED_RECORDS) {
    return;
  }

  const overflow = count - MAX_STORED_RECORDS;

  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const index = store.index('timestamp');
    let removed = 0;

    const cursorRequest = index.openCursor(null, 'next');

    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;

      if (!cursor || removed >= overflow) {
        return;
      }

      cursor.delete();
      removed += 1;
      cursor.continue();
    };

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Unable to trim the local sensor database.'));
  });
}

async function countStoredReadings(db?: IDBDatabase): Promise<number> {
  const database = db ?? (await openDatabase());

  return new Promise<number>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.count();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Unable to count local sensor records.'));
  });
}

export async function saveSensorReading(reading: SensorReading): Promise<void> {
  const db = await openDatabase();

  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.put(toStoredReading(reading));

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Unable to store the sensor reading.'));
  });

  await trimToLimit(db);
}

export async function loadRecentSensorReadings(limit = 500): Promise<SensorReading[]> {
  const db = await openDatabase();

  return new Promise<SensorReading[]>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const index = store.index('timestamp');
    const readings: SensorReading[] = [];
    const request = index.openCursor(null, 'prev');

    request.onsuccess = () => {
      const cursor = request.result;

      if (!cursor || readings.length >= limit) {
        resolve(readings.reverse());
        return;
      }

      readings.push(fromStoredReading(cursor.value as StoredSensorReading));
      cursor.continue();
    };

    request.onerror = () => reject(request.error ?? new Error('Unable to read the local sensor database.'));
  });
}

export async function getSensorReadingCount(): Promise<number> {
  return countStoredReadings();
}

export async function clearSensorReadings(): Promise<void> {
  const db = await openDatabase();

  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.clear();

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Unable to clear the local sensor database.'));
  });
}