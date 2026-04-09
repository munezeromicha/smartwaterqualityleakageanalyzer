# Smart Water Quality & Leakage Analyzer (AquaGuard)

An **IoT-based monitoring system** for municipal water pipelines and storage tanks. It continuously monitors water quality (pH, turbidity), detects leaks via flow sensors, stores synchronized readings locally in IndexedDB, and can trigger automatic valve shut-off and alerts when abnormal conditions are detected.

## Features

- **Real-time monitoring** — pH, turbidity, and flow rate with live sensor feeds from the Arduino serial stream
- **Local database** — Browser IndexedDB keeps synchronized timestamps and long-running records for time-series analysis
- **Calibration and normalization** — Raw ADC values are converted to meaningful scores and units with documented formulas
- **Leak detection** — Automatic detection of pipe bursts and valve shut-off to reduce water loss
- **AI predictions** — Planned for a future release; not part of the current dashboard
- **Historical analytics** — Interactive charts and export for reporting
- **Smart alerts** — Notifications when parameters exceed safety thresholds
- **Dashboard** — Web interface for administrators to view status and alerts

## Tech stack

- **Frontend:** Vite, React, TypeScript, Tailwind CSS, shadcn/ui
- **Backend / data:** Live Arduino serial input in the browser, plus local IndexedDB storage for timestamps and history; optional future bridge to Supabase / Node.js if you want cloud persistence

## Quick start

```bash
# Install dependencies
npm i

# Start development server
npm run dev
```

Then open the app (e.g. `http://localhost:5173`). Use Chrome or Edge, connect the Arduino from the dashboard, and use the **Landing** page for an overview and **Documentation** for full project description, hardware list, budget (RWF), and technical reference.

## Project structure

- **Landing** (`/`) — Introduction, “How it works” flow, features, call-to-action
- **Documentation** (`/documentation`) — Introduction, expected results, hardware/software, calibration formulas, local storage model, budget table, development process, and technical sections (architecture, sensors, valve logic)
- **Dashboard** (`/dashboard`) — Real-time sensor cards, normalized multi-line chart, leak detection, alerts, and live Arduino serial connection (login required)

## Documentation

For a complete description including:

- Problem statement (contamination + leakage)
- System flow (pipeline → sensors → microcontroller → cloud → alerts/valve)
- Hardware requirements and estimated prices (RWF)
- Software requirements and development steps
- Expected results and final deliverables

see the in-app **[Documentation](/documentation)** page or the project brief.

## License

All rights reserved.
