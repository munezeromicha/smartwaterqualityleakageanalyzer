import { motion } from 'framer-motion';
import { SensorReading } from '@/lib/sensorData';
import { Brain, TrendingUp, Shield } from 'lucide-react';

interface Props {
  reading: SensorReading;
}

export default function AIPredictionPanel({ reading }: Props) {
  const { aiPrediction, predictionConfidence } = reading;

  const predictionInfo = {
    safe: { label: 'Water Quality: Safe', color: 'text-water-safe', bg: 'bg-water-safe', icon: Shield },
    warning: { label: 'Potential Risk Detected', color: 'text-water-warning', bg: 'bg-warning', icon: TrendingUp },
    danger: { label: 'Contamination Alert', color: 'text-water-danger', bg: 'bg-danger', icon: Brain },
  };

  const info = predictionInfo[aiPrediction];
  const InfoIcon = info.icon;

  return (
    <div className="glass-card rounded-xl p-5">
      <div className="flex items-center gap-2 mb-4">
        <Brain className="h-5 w-5 text-primary" />
        <h3 className="text-lg font-semibold text-foreground">AI Prediction Module</h3>
      </div>

      <motion.div
        key={aiPrediction}
        initial={{ opacity: 0, x: -10 }}
        animate={{ opacity: 1, x: 0 }}
        className="space-y-4"
      >
        <div className="flex items-center gap-3">
          <InfoIcon className={`h-8 w-8 ${info.color}`} />
          <div>
            <p className={`font-bold text-lg ${info.color}`}>{info.label}</p>
            <p className="text-xs text-muted-foreground">Random Forest + LSTM Ensemble</p>
          </div>
        </div>

        {/* Confidence bar */}
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-muted-foreground">Prediction Confidence</span>
            <span className="text-mono font-semibold text-foreground">{predictionConfidence}%</span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${predictionConfidence}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className={`h-full rounded-full ${info.bg}`}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-lg bg-muted/50">
            <p className="text-xs text-muted-foreground">Contamination Risk</p>
            <p className="text-mono font-bold text-foreground">
              {aiPrediction === 'safe' ? 'Low' : aiPrediction === 'warning' ? 'Medium' : 'High'}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-muted/50">
            <p className="text-xs text-muted-foreground">Leak Probability</p>
            <p className="text-mono font-bold text-foreground">
              {reading.leakDetected ? '92%' : `${Math.round(reading.flowRate / 2)}%`}
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
