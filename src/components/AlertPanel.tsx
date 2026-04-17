import { SensorAlert } from '@/lib/sensorData';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, X } from 'lucide-react';

interface Props {
  alerts: SensorAlert[];
  onDismiss: (id: string) => void;
}

export default function AlertPanel({ alerts, onDismiss }: Props) {
  return (
    <div className="glass-card rounded-xl p-5">
      <div className="flex items-center gap-2 mb-4">
        <Bell className="h-5 w-5 text-primary" />
        <h3 className="text-lg font-semibold text-foreground">Recent Alerts</h3>
        <span className="ml-auto bg-water-danger/20 text-water-danger text-xs font-bold px-2 py-0.5 rounded-full">
          {alerts.length}
        </span>
      </div>
      <div className="space-y-2 max-h-64 overflow-y-auto">
        <AnimatePresence>
          {alerts.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">No recent alerts</p>
          )}
          {alerts.map(alert => (
            <motion.div
              key={alert.id}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className={`flex items-start justify-between gap-3 p-3 rounded-lg text-sm ${
                alert.severity === 'critical'
                  ? 'bg-water-danger/10 border border-water-danger/20'
                  : 'bg-water-warning/10 border border-water-warning/20'
              }`}
            >
              <div>
                <span className={`font-medium ${alert.severity === 'critical' ? 'text-water-danger' : 'text-water-warning'}`}>
                  {alert.kind === 'leak' ? '🚨 Leak' : alert.severity === 'critical' ? '🔴 Critical' : '🟡 Warning'}
                </span>
                <span className="text-muted-foreground ml-2 text-xs block">
                  {alert.message}
                </span>
                <span className="text-muted-foreground text-xs block mt-1">
                  pH:{alert.reading.pH.toFixed(2)} Turbidity:{alert.reading.turbidityNTU.toFixed(2)} NTU TDS:{Math.round(alert.reading.tdsPPM)} ppm Flow:{alert.reading.flowLS.toFixed(3)} L/s
                </span>
              </div>
              <button
                onClick={() => onDismiss(alert.id)}
                aria-label="Dismiss alert"
                title="Dismiss alert"
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
