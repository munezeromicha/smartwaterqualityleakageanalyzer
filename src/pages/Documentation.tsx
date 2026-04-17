import { motion } from 'framer-motion';
import { Droplets, Activity, Eye, Waves, Cpu, Database, Server, Cog, BookOpen, Target, Package, Box, Code, Wallet, ListOrdered } from 'lucide-react';
import { Link } from 'react-router-dom';

const overviewSections = [
  {
    title: 'Introduction',
    icon: BookOpen,
    content: `Access to clean and safe drinking water is one of the most important public health priorities. Water distributed through municipal pipelines must meet specific safety standards to protect people from diseases and contamination.

The system addresses two major problems:

**1. Water contamination** — when harmful substances affect water quality (measured by pH and turbidity).

**2. Water leakage** — leading to significant water loss in pipelines (detected via flow sensors).

This project proposes a **Smart Water Quality and Leakage Analyzer**: an IoT-based monitoring system that continuously monitors water quality and detects pipeline leaks automatically. It uses sensors, a microcontroller, browser-based serial ingestion, and local persistence to analyze water conditions in real time and send alerts when abnormal conditions are detected.`,
  },
  {
    title: 'Expected Results',
    icon: Target,
    content: `The project is designed to achieve:

• **Continuous monitoring** of water quality (pH, turbidity, TDS, flow)
• **Early detection** of water contamination
• **Detection of water leakage** in pipelines
• **Reduction of non-revenue water** losses
• **Improvement of public water safety**`,
  },
  {
    title: 'Final Project Output',
    icon: Package,
    content: `The final implementation includes:

• **A working IoT-based water monitoring device** — sensors and microcontroller deployed at the pipeline or tank
• **A real-time monitoring dashboard** — web interface (this application) for administrators to view live data, alerts, and historical trends
• **An automatic leak detection and protection system** — solenoid valve shut-off and alerts to reduce water loss and protect infrastructure`,
  },
  {
    title: 'Hardware Requirements',
    icon: Box,
    content: `**Microcontroller (e.g. ESP32)** — 20,000–35,000 RWF. Reads sensors, processes data, sends data via WiFi, controls solenoid valve.

**pH Sensor (e.g. DFRobot pH Kit)** — 80,000–120,000 RWF. Measures acidity/alkalinity; detects chemical contamination; ensures pH within safe limits (e.g. 6.5–8.5).

**Turbidity Sensor (e.g. SEN0189)** — 20,000–35,000 RWF. Measures cloudiness/clarity (NTU); detects dirty or suspended particles.

**TDS Sensor (e.g. TDS Meter v1.0)** — 25,000–45,000 RWF. Measures dissolved solids (ppm); helps detect salinity/contamination above safe limits (e.g. > 500 ppm).

**Water Flow Sensor (e.g. YF-S201)** — 10,000–20,000 RWF per unit. Monitors flow rate; detects abnormal flow indicating leakage.

**Solenoid Valve (e.g. 12V Water Valve)** — 20,000–35,000 RWF. Automatically shuts off water during pipe bursts to prevent excessive loss.

**Relay Module (e.g. 5V Relay)** — 5,000–10,000 RWF. Allows microcontroller to safely control the solenoid valve.

**GSM Module (e.g. SIM800L)** — 15,000–25,000 RWF. Optional; for SMS alerts and remote data when WiFi is not available.

**Power Supply (e.g. 12V 10A adapter, battery, or solar)** — 10,000–20,000 RWF.`,
  },
  {
    title: 'Software Requirements',
    icon: Code,
    content: `**Programming the device**
• Arduino IDE with C/C++ to write firmware for the microcontroller and sensors.

**Monitoring dashboard (this app)**
• React (frontend) reads live sensor output from the ESP32 over Web Serial, stores synchronized readings in IndexedDB, and displays water quality metrics, alerts, and system status in real time.

**Data conversion and normalization**
• Raw ADC and pulse values are converted into readable values using the formulas documented below.

**AI prediction module**
• Planned for a later release. The current build intentionally focuses on live sensor ingestion, leak detection, and alerts.`,
  },
  {
    title: 'Development Process',
    icon: ListOrdered,
    content: `**Step 1: Hardware setup** — Install sensors in the water pipeline or tank; connect them to the ESP32 (or similar) microcontroller.

**Step 2: Sensor calibration** — Calibrate pH and turbidity sensors so readings are accurate and reliable.

**Step 3: Data processing** — Microcontroller reads sensor values and compares them to safety limits (e.g. pH < 6 → contamination alert; turbidity below the clean-water reference → dirty water; sudden flow change → possible leakage).

**Step 4: Alert system** — When abnormal conditions are detected, send alerts via SMS, dashboard, or mobile app to administrators.

**Step 5: Automatic valve control** — On pipe burst or major leakage, activate the solenoid valve to shut off the water supply and limit damage.`,
  },
];

const sections = [
  {
    title: 'System Architecture',
    icon: Server,
    content: `The Smart Water Quality & Leakage Analyzer follows a layered architecture:

  • **Sensor Layer** — pH, turbidity, and flow sensors continuously collect water quality data.
  • **Data Ingestion** — Readings are transmitted over USB serial to the browser dashboard.
  • **Processing Layer** — Data is validated, normalized, timestamped, and stored locally in IndexedDB.
  • **Actuator Layer** — Automatic valve shut-off triggered when danger thresholds are exceeded.
  • **Dashboard** — Real-time web interface for monitoring, alerts, and historical analysis.`,
  },
  {
    title: 'Sensor Descriptions',
    icon: Droplets,
    content: `**pH Sensor** — Measures hydrogen ion concentration (0-14 scale). Safe municipal water: 6.5–8.5 pH. Uses glass electrode with Ag/AgCl reference.

  **Turbidity Sensor** — Measures water clarity in NTU (Nephelometric Turbidity Units). Safe limit for municipal water is typically ≤ 5 NTU.

  **TDS Sensor** — Measures total dissolved solids (ppm). Safe operating limit in this project: ≤ 500 ppm.

  **Flow Rate Sensor** — Measures flow in L/s. Detects abnormal spikes indicating leakage/pipe bursts. Uses Hall-effect turbine flow sensor.

  **Sensor ID** — The Arduino packet includes a device identifier so each reading can be traced back to its source.`,
  },
  {
    title: 'Data Collection Method',
    icon: Database,
    content: `Sensors sample at roughly 1-second intervals. Each reading includes:
  - Timestamp (UTC)
  - Sensor ID
  - pH value (float)
  - Turbidity (float, NTU)
  - TDS (float, ppm)
  - Flow rate (float, L/s)

  Data is buffered locally on the microcontroller (ESP32/Arduino) and transmitted as serial packets. The browser stores each packet in IndexedDB with a synchronized timestamp so it can be replayed in the chart and retained across refreshes.

  **Calibration and conversion formulas**

  Raw ADC (ESP32 12-bit):
  - ADC to voltage: voltage = rawADC * (3.3 / 4095.0)

  pH (linear calibrated model used in firmware):
  - voltagePH = phRaw * (3.3 / 4095.0)
  - pH = PH_SLOPE * voltagePH + PH_INTERCEPT
    - PH_SLOPE = -5.7
    - PH_INTERCEPT = 21.34

  Turbidity (NTU polynomial used in firmware):
  - voltageTurb = turbidityRaw * (3.3 / 4095.0)
  - turbidityNTU = (-1120.4 * voltageTurb^2) + (5742.3 * voltageTurb) - 4352.9
  - clamp: if turbidityNTU < 0, set to 0

  TDS (ppm polynomial used in firmware):
  - voltageTDS = tdsRaw * (3.3 / 4095.0)
  - TDSppm = (133.42 * voltageTDS^3 - 255.86 * voltageTDS^2 + 857.39 * voltageTDS) * 0.5

  Flow (L/s used in firmware):
  - flowRateLS = pulseCount / (7.5 * 60.0) measured over 1 second

  Classification rules (point-level labels):
  - badWater = (pH < 6.5) OR (pH > 8.5) OR (turbidityNTU > 5) OR (TDSppm > 500)
  - leak = (flowRateLS > 0.05)
  - SAFE_WATER: !badWater AND !leak
  - BAD_WATER: badWater AND !leak
  - LEAK_DETECTED: !badWater AND leak
  - CRITICAL_CONDITION: badWater AND leak

  Normalization for dashboard percentages (0–100% per sensor):
  - pH score: mapped to 0–100% using safe range 6.5–8.5 and warning range 6.0–9.0 (piecewise linear).
  - turbidity% = clamp((10 - turbidityNTU) / (10 - 5) * 100) where safeMax=5 NTU and warningMax=10 NTU
  - tds% = clamp((800 - TDSppm) / (800 - 500) * 100) where safeMax=500 ppm and warningMax=800 ppm
  - flow% = clamp((0.10 - flowRateLS) / (0.10 - 0.05) * 100) where leakThreshold=0.05 L/s and warningMax=0.10 L/s

  Correlation math (for understanding sensor relationship before classification):
  - Pearson correlation coefficient (r) computed on recent time-window pairs (e.g., pH vs turbidityNTU, turbidityNTU vs TDSppm).`,
  },
  {
    title: 'AI Prediction Module (planned)',
    icon: Cpu,
    content: `This module is intentionally not part of the current application release.

When it is added later, it can use historical sensor data to predict contamination risk and abnormal flow patterns.

For now, the dashboard relies on direct sensor readings and threshold-based leak/water-quality detection.`,
  },
  {
    title: 'Actuator Triggering Logic',
    icon: Cog,
    content: `The valve control system follows a priority-based decision tree:

  1. **Immediate Shut-off** — Flow rate > 3.0 L/min (pipe burst) → Close valve instantly
  2. **Threshold Breach** — pH < 6.5 or pH > 8.5, OR turbidity below the dirty-water reference → Close valve and raise an alert
  3. **Manual Override** — Admin can force open/close via dashboard

Valve reopens only after:
- All parameters return to safe range for 5 consecutive minutes
- OR manual admin override

All valve state changes are logged with timestamp, trigger reason, and operator (auto/manual).`,
  },
];

const prismaSchema = `// IndexedDB store: sensor_readings
{
  id: string,                // unique reading identifier
  sourceId: string,          // arduino-node-01
  timestamp: string,         // ISO timestamp for time-series alignment
  pH: number,
  turbidityNTU: number,
  tdsPPM: number,
  flowLS: number,
  leakDetected: boolean,
  valveStatus: "open" | "closed",
  waterStatus: "safe" | "warning" | "danger",
  firmwareClassification?: "SAFE_WATER" | "BAD_WATER" | "LEAK_DETECTED" | "CRITICAL_CONDITION",
  sampleTimeMs?: number
}

// Notes:
// - Stored in the browser using IndexedDB
// - Capped at 100000 records
// - Older records are trimmed automatically when the cap is exceeded`;

const pythonML = `# ml_service.py — Future ML Service Stub
# Planned for a later release.
# The current dashboard uses live sensor ingestion, local IndexedDB storage,
# and threshold-based leak / water-quality detection.`;

const budgetRows = [
  { component: 'ESP32', qty: 1, price: '30,000' },
  { component: 'pH Sensor', qty: 1, price: '100,000' },
  { component: 'TDS Sensor', qty: 1, price: '35,000' },
  { component: 'Turbidity Sensor', qty: 1, price: '30,000' },
  { component: 'Flow Sensors', qty: 2, price: '30,000' },
  { component: 'Solenoid Valve', qty: 1, price: '30,000' },
  { component: 'Relay Module', qty: 1, price: '8,000' },
  { component: 'GSM Module', qty: 1, price: '20,000' },
  { component: 'Power Supply', qty: 1, price: '15,000' },
  { component: 'Pipes and Wiring', qty: '—', price: '20,000' },
];

export default function Documentation() {
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 space-y-8 max-w-4xl">
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold gradient-text-water">Project Documentation</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Smart Water Quality & Leakage Analyzer — Overview, hardware, budget & technical reference
            </p>
          </div>
          <Link to="/dashboard" className="text-sm text-primary hover:underline shrink-0">Go to Dashboard →</Link>
        </motion.div>

        {/* Overview sections for clients and stakeholders */}
        {overviewSections.map((section, i) => {
          const Icon = section.icon;
          return (
            <motion.section
              key={section.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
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

        {/* Budget table */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="glass-card rounded-xl p-6"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-primary/10">
              <Wallet className="h-5 w-5 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-foreground">Estimated Project Budget (RWF)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-2 pr-4 font-semibold text-foreground">Component</th>
                  <th className="text-left py-2 pr-4 font-semibold text-foreground">Quantity</th>
                  <th className="text-right py-2 font-semibold text-foreground">Price (RWF)</th>
                </tr>
              </thead>
              <tbody>
                {budgetRows.map((row) => (
                  <tr key={row.component} className="border-b border-border/50">
                    <td className="py-2 pr-4 text-muted-foreground">{row.component}</td>
                    <td className="py-2 pr-4 text-muted-foreground">{row.qty}</td>
                    <td className="py-2 text-right text-foreground font-mono">{row.price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-muted-foreground mt-4">
            <strong className="text-foreground">Estimated total: ~318,000 RWF.</strong> Cost can be reduced to around 200,000 RWF depending on sensor selection and availability.
          </p>
        </motion.section>

        <h3 className="text-lg font-semibold text-foreground pt-4">Technical reference</h3>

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

        {/* Local database schema */}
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
            <h2 className="text-xl font-bold text-foreground">Local Database Schema (IndexedDB)</h2>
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
