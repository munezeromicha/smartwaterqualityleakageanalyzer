import { motion, AnimatePresence } from 'framer-motion';
import { SensorReading } from '@/lib/sensorData';
import { AlertTriangle, ShieldOff, ShieldCheck } from 'lucide-react';

interface Props {
  reading: SensorReading;
}

export default function LeakDetectionPanel({ reading }: Props) {
  const { leakDetected, valveStatus, flowLS } = reading;

  return (
    <div className="glass-card rounded-xl p-5">
      <h3 className="text-lg font-semibold text-foreground mb-4">Leak Detection & Valve Control</h3>

      <AnimatePresence mode="wait">
        {leakDetected ? (
          <motion.div
            key="leak"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="rounded-lg bg-water-danger/10 border border-water-danger/30 p-4 mb-4"
          >
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-8 w-8 text-water-danger animate-pulse" />
              <div>
                <p className="font-bold text-water-danger text-lg">⚠ Pipe Burst Detected!</p>
                <p className="text-sm text-muted-foreground">
                  Abnormal flow rate: <span className="text-mono font-semibold text-water-danger">{flowLS.toFixed(3)} L/s</span>
                </p>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="safe"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="rounded-lg bg-water-safe/10 border border-water-safe/30 p-4 mb-4"
          >
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-6 w-6 text-water-safe" />
              <p className="text-sm text-water-safe font-medium">No leaks detected. System normal.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Valve Status */}
      <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
        <div className="flex items-center gap-3">
          {valveStatus === 'open' ? (
            <ShieldCheck className="h-6 w-6 text-water-safe" />
          ) : (
            <ShieldOff className="h-6 w-6 text-water-danger" />
          )}
          <div>
            <p className="text-sm font-medium text-foreground">Main Valve</p>
            <p className="text-xs text-muted-foreground">Automatic control</p>
          </div>
        </div>
        <motion.div
          key={valveStatus}
          initial={{ scale: 0.8 }}
          animate={{ scale: 1 }}
          className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider ${
            valveStatus === 'open'
              ? 'bg-water-safe/20 text-water-safe'
              : 'bg-water-danger/20 text-water-danger'
          }`}
        >
          {valveStatus}
        </motion.div>
      </div>
    </div>
  );
}
