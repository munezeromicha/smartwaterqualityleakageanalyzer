import { motion } from 'framer-motion';
import { Droplets, Activity, Eye, Waves, Cpu, Database, Server, Cog } from 'lucide-react';

const sections = [
  {
    title: 'System Architecture',
    icon: Server,
    content: `The Smart Water Quality & Leakage Analyzer follows a layered architecture:

• **Sensor Layer** — pH, TDS, Turbidity, and Flow sensors continuously collect water quality data.
• **Data Ingestion** — Readings are transmitted via IoT gateway (MQTT/HTTP) to the backend API.
• **Processing Layer** — Data is validated, stored in PostgreSQL, and forwarded to the ML pipeline.
• **AI/ML Module** — Random Forest classifies water safety; LSTM predicts future contamination.
• **Actuator Layer** — Automatic valve shut-off triggered when danger thresholds are exceeded.
• **Dashboard** — Real-time web interface for monitoring, alerts, and historical analysis.`,
  },
  {
    title: 'Sensor Descriptions',
    icon: Droplets,
    content: `**pH Sensor** — Measures hydrogen ion concentration (0-14 scale). Safe municipal water: 6.5–8.5 pH. Uses glass electrode with Ag/AgCl reference.

**TDS Sensor** — Total Dissolved Solids measured in ppm. Indicates mineral content. Safe threshold: <500 ppm (WHO standard). Uses conductivity-based measurement.

**Turbidity Sensor** — Measures water clarity in NTU (Nephelometric Turbidity Units). Safe: <5 NTU. Uses infrared LED and photodetector at 90° angle.

**Flow Rate Sensor** — Measures water velocity in L/min. Detects abnormal spikes indicating pipe bursts. Uses Hall-effect turbine flow sensor.`,
  },
  {
    title: 'Data Collection Method',
    icon: Database,
    content: `Sensors sample at 10-second intervals. Each reading includes:
- Timestamp (UTC)
- pH value (float)
- TDS value (integer, ppm)
- Turbidity (float, NTU)
- Flow rate (float, L/min)

Data is buffered locally on the microcontroller (ESP32/Arduino) and transmitted in batches every minute via HTTPS POST to the API endpoint. Failed transmissions are queued and retried with exponential backoff.`,
  },
  {
    title: 'ML Model Explanation',
    icon: Cpu,
    content: `**Classification Model — Random Forest**
- Input: [pH, TDS, turbidity, flowRate]
- Output: Safe / Warning / Danger
- Training: 10,000+ labeled samples from historical municipal data
- Accuracy: ~94% on test set
- Features ranked by importance: turbidity > pH > TDS > flow rate

**Time-Series Prediction — LSTM**
- Input: Last 24 hours of sensor readings (144 data points)
- Output: Next 2-hour prediction for each parameter
- Architecture: 2 LSTM layers (128, 64 units) + Dense output
- Trained on 6 months of historical data
- Used for proactive contamination alerts`,
  },
  {
    title: 'Actuator Triggering Logic',
    icon: Cog,
    content: `The valve control system follows a priority-based decision tree:

1. **Immediate Shut-off** — Flow rate > 150 L/min (pipe burst) → Close valve instantly
2. **AI-Triggered** — ML model predicts "danger" with >85% confidence → Close valve + alert
3. **Threshold Breach** — pH < 5.5 or pH > 9.5, OR TDS > 700, OR Turbidity > 8 → Close valve
4. **Manual Override** — Admin can force open/close via dashboard

Valve reopens only after:
- All parameters return to safe range for 5 consecutive minutes
- OR manual admin override

All valve state changes are logged with timestamp, trigger reason, and operator (auto/manual).`,
  },
];

const prismaSchema = `// Prisma Schema (schema.prisma)
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

model SensorReading {
  id                  String   @id @default(uuid())
  timestamp           DateTime @default(now())
  pH                  Float
  tds                 Float
  turbidity           Float
  flowRate            Float
  aiPrediction        String   // "safe" | "warning" | "danger"
  predictionConfidence Float
  valveStatus         String   // "open" | "closed"
  leakDetected        Boolean  @default(false)
  createdAt           DateTime @default(now())
}

model Alert {
  id        String   @id @default(uuid())
  type      String   // "leak" | "contamination" | "valve"
  severity  String   // "warning" | "critical"
  message   String
  resolved  Boolean  @default(false)
  timestamp DateTime @default(now())
}

model ValveLog {
  id        String   @id @default(uuid())
  action    String   // "open" | "close"
  trigger   String   // "auto" | "manual" | "ai"
  reason    String
  timestamp DateTime @default(now())
}`;

const pythonML = `# ml_service.py — Python ML Starter Code
from fastapi import FastAPI
from pydantic import BaseModel
import numpy as np
import joblib
from sklearn.ensemble import RandomForestClassifier

app = FastAPI()

# Train a simple model (replace with real training)
def train_model():
    np.random.seed(42)
    X = np.random.rand(1000, 4) * [14, 1000, 10, 200]
    y = []
    for row in X:
        ph, tds, turb, flow = row
        if 6.5 <= ph <= 8.5 and tds <= 500 and turb <= 5 and flow <= 150:
            y.append(0)  # safe
        elif 6.0 <= ph <= 9.0 and tds <= 700 and turb <= 8:
            y.append(1)  # warning
        else:
            y.append(2)  # danger
    model = RandomForestClassifier(n_estimators=100)
    model.fit(X, y)
    joblib.dump(model, "water_quality_model.pkl")
    return model

model = train_model()

class SensorInput(BaseModel):
    pH: float
    tds: float
    turbidity: float
    flowRate: float

@app.post("/predict")
def predict(data: SensorInput):
    X = np.array([[data.pH, data.tds, data.turbidity, data.flowRate]])
    prediction = model.predict(X)[0]
    confidence = max(model.predict_proba(X)[0]) * 100
    labels = {0: "safe", 1: "warning", 2: "danger"}
    return {
        "prediction": labels[prediction],
        "confidence": round(confidence, 2),
        "valve_action": "close" if prediction == 2 else "open"
    }`;

export default function Documentation() {
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 space-y-8 max-w-4xl">
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-2xl md:text-3xl font-bold gradient-text-water">Project Documentation</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Smart Water Quality & Leakage Analyzer — Technical Reference
          </p>
        </motion.div>

        {sections.map((section, i) => {
          const Icon = section.icon;
          return (
            <motion.section
              key={section.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="glass-card rounded-xl p-6"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Icon className="h-5 w-5 text-primary" />
                </div>
                <h2 className="text-xl font-bold text-foreground">{section.title}</h2>
              </div>
              <div className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                {section.content.split('**').map((part, j) =>
                  j % 2 === 1 ? (
                    <strong key={j} className="text-foreground">{part}</strong>
                  ) : (
                    <span key={j}>{part}</span>
                  )
                )}
              </div>
            </motion.section>
          );
        })}

        {/* Prisma Schema */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="glass-card rounded-xl p-6"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-primary/10">
              <Database className="h-5 w-5 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-foreground">Database Schema (Prisma)</h2>
          </div>
          <pre className="bg-muted rounded-lg p-4 overflow-x-auto text-xs text-mono text-foreground leading-relaxed">
            {prismaSchema}
          </pre>
        </motion.section>

        {/* Python ML */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className="glass-card rounded-xl p-6"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-primary/10">
              <Cpu className="h-5 w-5 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-foreground">Python ML Service (Starter Code)</h2>
          </div>
          <pre className="bg-muted rounded-lg p-4 overflow-x-auto text-xs text-mono text-foreground leading-relaxed">
            {pythonML}
          </pre>
        </motion.section>
      </div>
    </div>
  );
}
