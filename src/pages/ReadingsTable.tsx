import { useEffect, useMemo, useState } from 'react';
import { fetchReadingsPageFromBackend, getReadingCountFromBackend } from '@/integrations/backend/api';
import { Button } from '@/components/ui/button';

type BackendRow = Record<string, unknown>;

function formatCell(value: unknown): string {
  if (value === null || typeof value === 'undefined') return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof Date) return value.toISOString();
  return JSON.stringify(value);
}

export default function ReadingsTable() {
  const pageSize = 10000;
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState<number | null>(null);
  const [rows, setRows] = useState<BackendRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalPages = useMemo(() => {
    if (total === null) return null;
    return Math.max(1, Math.ceil(total / pageSize));
  }, [total]);

  const offset = (page - 1) * pageSize;

  const columns = useMemo(() => {
    const keys = new Set<string>();
    for (const row of rows) {
      Object.keys(row).forEach((k) => keys.add(k));
    }
    // keep some key columns first if present
    const priority = ['id', 'sensor_id', 'recorded_at', 'sample_time_ms', 'ph_value', 'turbidity_ntu', 'tds_ppm', 'flow_l_s', 'leak_detected', 'bad_water', 'classification'];
    const ordered = [
      ...priority.filter((k) => keys.has(k)),
      ...Array.from(keys).filter((k) => !priority.includes(k)).sort(),
    ];
    return ordered;
  }, [rows]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const count = await getReadingCountFromBackend();
        if (!cancelled) setTotal(count);
      } catch (e) {
        if (!cancelled) setTotal(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const data = (await fetchReadingsPageFromBackend({ limit: pageSize, offset })) as unknown as BackendRow[];
        if (!cancelled) setRows(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load readings.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [offset]);

  const canPrev = page > 1;
  const canNext = totalPages ? page < totalPages : rows.length === pageSize;

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 space-y-4">
        <div className="glass-card rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-foreground">Database Readings</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Backend table view (page size: {pageSize.toLocaleString()}). Use pagination to browse up to 100,000+ rows.
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {total !== null ? `${total.toLocaleString()} total rows.` : 'Total rows: —'}
              </p>
              {error ? <p className="text-sm text-water-danger mt-2">{error}</p> : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" disabled={!canPrev || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </Button>
              <div className="px-3 py-2 rounded-lg bg-muted/50 text-sm text-foreground">
                Page <span className="font-semibold">{page}</span>
                {totalPages ? (
                  <>
                    {' '}
                    / <span className="font-semibold">{totalPages}</span>
                  </>
                ) : null}
              </div>
              <Button variant="outline" disabled={!canNext || loading} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </div>

        <div className="glass-card rounded-xl p-0 overflow-hidden">
          <div className="overflow-auto max-h-[70vh]">
            <table className="w-full text-sm border-collapse">
              <thead className="sticky top-0 bg-background/95 backdrop-blur border-b border-border">
                <tr>
                  {columns.map((col) => (
                    <th key={col} className="text-left py-2 px-3 font-semibold text-foreground whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td className="py-6 px-3 text-muted-foreground" colSpan={Math.max(columns.length, 1)}>
                      Loading…
                    </td>
                  </tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr>
                    <td className="py-6 px-3 text-muted-foreground" colSpan={Math.max(columns.length, 1)}>
                      No rows returned.
                    </td>
                  </tr>
                )}
                {!loading &&
                  rows.map((row, idx) => (
                    <tr
                      key={String(
                        typeof row.id === 'string' || typeof row.id === 'number'
                          ? row.id
                          : idx
                      )}
                      className="border-b border-border/50 hover:bg-muted/30"
                    >
                      {columns.map((col) => (
                        <td key={col} className="py-2 px-3 text-muted-foreground align-top whitespace-nowrap">
                          {formatCell(row[col])}
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

