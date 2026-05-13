import SensorCard from '@/components/SensorCard';
import SensorCharts from '@/components/SensorCharts';
import LeakDetectionPanel from '@/components/LeakDetectionPanel';
import AlertPanel from '@/components/AlertPanel';
import SensorInsights from '@/components/SensorInsights';
import ProcessingPipelinePanel from '@/components/ProcessingPipelinePanel';
import { useSensorData } from '@/hooks/useSensorData';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { getNormalizedChartSeries } from '@/lib/sensorData';

const Index = () => {
  const {
    currentReading,
    history,
    alerts,
    dismissAlert,
    clearHistory,
    connected,
    connecting,
    supported,
    loadingStoredData,
    error,
    connect,
    disconnect,
    recordCount,
  } = useSensorData();

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 space-y-6">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-2xl md:text-3xl font-bold gradient-text-water">
            Water Quality & Leakage Monitor
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Live Arduino sensor stream for municipal water safety monitoring
          </p>
        </motion.div>

        <div className="glass-card rounded-xl p-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-base font-semibold text-foreground">Live sensor connection</h2>
            <p className="text-sm text-muted-foreground mt-1">
              {supported
                ? 'Connect the ESP32 over USB and stream pH, turbidity, and flow readings directly into the dashboard.'
                : 'This browser does not support Web Serial. Use Chrome or Edge on localhost or HTTPS.'}
            </p>
            <p className="text-xs text-muted-foreground mt-2">
              {loadingStoredData ? 'Loading local records…' : `${recordCount.toLocaleString()} readings stored locally in IndexedDB.`}
            </p>
            {error && <p className="text-sm text-water-danger mt-2">{error}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                connected ? 'bg-water-safe/20 text-water-safe' : 'bg-muted text-muted-foreground'
              }`}
            >
              {connected ? 'Connected' : 'Disconnected'}
            </span>
            {connected ? (
              <Button variant="outline" onClick={disconnect}>
                Disconnect
              </Button>
            ) : (
              <Button onClick={connect} disabled={!supported || connecting}>
                {connecting ? 'Connecting…' : 'Connect Sensor'}
              </Button>
            )}
            <Button variant="ghost" onClick={() => void clearHistory()} disabled={recordCount === 0 && history.length === 0}>
              Clear database (local + backend)
            </Button>
          </div>
        </div>

        <ProcessingPipelinePanel liveReading={currentReading} liveConnected={connected} />

        {!currentReading ? (
          <div className="glass-card rounded-xl p-8 text-center">
            <p className="text-lg font-semibold text-foreground">Waiting for Arduino data</p>
            <p className="text-sm text-muted-foreground mt-2">
              Open the serial connection to start streaming live readings.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(() => {
                const series = getNormalizedChartSeries(currentReading);
                const tdsMissing = series.tdsSafety === null;
                return (
                  <>
                    <SensorCard title="pH (%)" percent={series.pHScore} rawValue={Number(series.pH.toFixed(2))} rawUnit="pH" type="pH" icon="pH" />
                    <SensorCard
                      title="Turbidity (%)"
                      percent={series.turbidityClarity}
                      rawValue={Number(series.turbidityNTU.toFixed(2))}
                      rawUnit="NTU"
                      type="turbidityNTU"
                      icon="turbidity"
                    />
                    <SensorCard
                      title="TDS (%)"
                      percent={tdsMissing ? 0 : series.tdsSafety}
                      rawValue={Math.round(series.tdsPPM)}
                      rawUnit="ppm"
                      rawNote={tdsMissing ? 'No signal / check calibration' : undefined}
                      type="tdsPPM"
                      icon="tds"
                    />
                    <SensorCard
                      title="Flow (%)"
                      percent={series.flowSafety}
                      rawValue={Number(series.flowLS.toFixed(3))}
                      rawUnit="L/s"
                      rawNote={series.flowLS === 0 ? 'No flow detected' : undefined}
                      type="flowLS"
                      icon="flow"
                    />
                  </>
                );
              })()}
            </div>

            {/* Charts */}
            <SensorCharts data={history} />

            {/* Correlation and class summary */}
            <SensorInsights data={history} />

            {/* Bottom panels */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <LeakDetectionPanel reading={currentReading} />
              <AlertPanel alerts={alerts} onDismiss={dismissAlert} />
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Index;
