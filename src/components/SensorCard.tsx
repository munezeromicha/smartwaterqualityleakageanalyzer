import { motion } from 'framer-motion';
import { getStatus } from '@/lib/sensorData';
import { Droplets, Eye, Waves, Gauge } from 'lucide-react';

interface SensorCardProps {
  title: string;
  percent: number;
  rawValue: number;
  rawUnit: string;
  rawNote?: string;
  type: 'pH' | 'turbidityNTU' | 'tdsPPM' | 'flowLS';
  icon: 'pH' | 'turbidity' | 'tds' | 'flow';
}

const icons = {
  pH: Droplets,
  turbidity: Eye,
  tds: Gauge,
  flow: Waves,
};

const statusColors = {
  safe: 'border-water-safe/40 shadow-water-safe/10',
  warning: 'border-water-warning/40 shadow-water-warning/10',
  danger: 'border-water-danger/40 shadow-water-danger/10',
};

const statusDot = {
  safe: 'bg-safe',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

export default function SensorCard({ title, percent, rawValue, rawUnit, rawNote, type, icon }: SensorCardProps) {
  const status = getStatus(rawValue, type);
  const Icon = icons[icon];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`glass-card rounded-xl p-5 border-2 shadow-xl transition-all duration-500 ${statusColors[status]}`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-primary/10">
            <Icon className="h-5 w-5 text-primary" />
          </div>
          <span className="text-sm font-medium text-muted-foreground">{title}</span>
        </div>
        <div className="relative flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 rounded-full ${statusDot[status]}`} />
          {status === 'danger' && (
            <span className={`absolute h-2.5 w-2.5 rounded-full ${statusDot[status]} animate-ping`} />
          )}
          <span className={`text-xs font-semibold capitalize status-${status}`}>{status}</span>
        </div>
      </div>
      <motion.div
        key={percent}
        initial={{ scale: 1.1 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 300 }}
        className="text-mono"
      >
        <span className="text-3xl font-bold text-foreground">{Math.round(percent)}</span>
        <span className="text-sm text-muted-foreground ml-1">%</span>
        <div className="text-xs text-muted-foreground mt-1">
          {rawValue} {rawUnit}
          {rawNote ? <span className="ml-2 text-muted-foreground/80">({rawNote})</span> : null}
        </div>
      </motion.div>
    </motion.div>
  );
}
