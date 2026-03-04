import SensorCard from '@/components/SensorCard';
import SensorCharts from '@/components/SensorCharts';
import LeakDetectionPanel from '@/components/LeakDetectionPanel';
import AIPredictionPanel from '@/components/AIPredictionPanel';
import AlertPanel from '@/components/AlertPanel';
import { useSensorData } from '@/hooks/useSensorData';
import { motion } from 'framer-motion';

const Index = () => {
  const { currentReading, history, alerts, dismissAlert } = useSensorData(3000);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 space-y-6">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-2xl md:text-3xl font-bold gradient-text-water">
            Water Quality & Leakage Monitor
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Real-time municipal water safety monitoring system
          </p>
        </motion.div>

        {/* Sensor Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SensorCard title="pH Level" value={currentReading.pH} unit="pH" type="pH" icon="pH" />
          <SensorCard title="TDS" value={currentReading.tds} unit="ppm" type="tds" icon="tds" />
          <SensorCard title="Turbidity" value={currentReading.turbidity} unit="NTU" type="turbidity" icon="turbidity" />
          <SensorCard title="Flow Rate" value={currentReading.flowRate} unit="L/min" type="flowRate" icon="flow" />
        </div>

        {/* Charts */}
        <SensorCharts data={history} />

        {/* Bottom panels */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <LeakDetectionPanel reading={currentReading} />
          <AIPredictionPanel reading={currentReading} />
          <AlertPanel alerts={alerts} onDismiss={dismissAlert} />
        </div>
      </div>
    </div>
  );
};

export default Index;
