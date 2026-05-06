# Notebook Guide — `data_representation/index.ipynb`

This document explains **all steps** in `data_representation/index.ipynb`, how to run them, what each section does, and how to test that everything works.

It also documents the **fixes/changes** made during implementation so the notebook runs with your real project data (Postgres + backend API) and plots correctly.

---

## What the notebook is for (project goal)

You collect sensor readings from multiple devices (4 sensors/devices). The notebook turns those raw readings into:

- **Clean data** you can trust (missing values, outliers, type issues handled)
- **Normalized features** (scaling) so sensors with different units can be compared
- **Correlation insights** to understand relationships between sensor variables
- **Point-level labels** per reading (`Normal`, `Warning`, `Critical`, `Anomaly`)
- **Augmented dataset** (bootstrap sampling) to expand dataset size for experiments
- **Statistics and grouped analysis** (by class and by device)
- **Machine Learning models** (Logistic Regression + Random Forest) to predict the label
- **Rule-based decision logic** (IF–THEN + decision table) and comparison to ML
- **Live plots** to show the latest data “whenever you catch it”

---

## IMPORTANT: Data assumptions

The notebook works with **any** DataFrame `df` that contains numeric sensor columns, but it is optimized for your project schema (`sensor_readings` table), which typically includes:

- **device column**: `sensor_id`
- **timestamp column**: `recorded_at`
- **sensor numeric columns**: `flow_l_s`, `turbidity_ntu`, `tds_ppm`, `ph_value`
- optional metadata columns (including `raw_payload`, which can be a dict)

---

## How to run the notebook (recommended order)

Run top-to-bottom in this order. If you change earlier cells (like `sensor_cols`) re-run everything below that point.

### Step 0 — Imports + data loading (creates `df`)

**What it does**
- Imports required libraries.
- Ensures you have a DataFrame named `df`.

**Auto-loading behavior (REAL SERVER DATA first)**
If `df` is NOT defined yet, the notebook tries:

1) **Server HTTP API (preferred)**: `GET /health`, `GET /api/readings/count`, `GET /api/readings` from `http://localhost:4000`  
   This ensures the notebook shows the **same data your server is serving**.
2) **Direct Postgres fallback** using `.env` `DATABASE_URL` (only if the server is down)

**Expected output**
- A print like `Loaded df from SERVER HTTP API (http://localhost:4000). Total readings on server: ...`
- If the backend is down, a print like `Loaded df from Postgres (fallback).`
- Then `df shape: (rows, cols)` and a small `df.head(3)` preview.

**If it fails**
- Preferred: start the backend server (port `4000`) and re-run the cell.
- Fallback: start Postgres and confirm your `.env` contains `DATABASE_URL`.

### How to ensure readings are truly “real/live” (not seeded)
Your project has a seeding script (`server/seedSensorData.ts`) that can generate synthetic data. Seeded rows often include `raw_payload.generated=true`.

The notebook prints a hint like:
- `Note: about X% of sampled rows look GENERATED/SEEDED ...`

**To view only live device/API readings**
- Run your real ingestion (devices posting to `POST /api/readings`)
- Avoid running the seeding script (or clear seeded rows)
- Verify:
  - `GET /health` returns connected
  - `GET /api/readings/count` increases when devices send new readings

---

## 1) Identify devices, timestamps, and sensor columns

**What it does**
- Tries to infer:
  - `ts_col` (timestamp column)
  - `device_col` (device identifier column)
  - `sensor_cols` (numeric sensor columns used for analysis)

**Why it matters**
Time-series analysis depends on knowing time and device grouping.

**Expected output**
- Prints inferred column names.
- Shows a small preview of `[ts_col, device_col, *sensor_cols]` if present.

**Manual override (when needed)**
If inference picks wrong columns, edit the override lines in the notebook:
- `ts_col = "recorded_at"`
- `device_col = "sensor_id"`
- `sensor_cols = ["flow_l_s", "turbidity_ntu", "tds_ppm", "ph_value"]`

---

## 2) Data cleaning & preparation

**What it does**
- Converts timestamp to datetime (if present)
- Removes duplicates
- Sorts by device + time (if present)
- Forces sensor columns to numeric
- Fills missing values (interpolation + ffill/bfill + median fallback)
- Clips outliers with IQR (winsorization)

### Change made (bug fix): duplicate removal with dict columns

Your dataset can include columns like `raw_payload` that are Python `dict` objects.
`pandas.drop_duplicates()` can crash with:

> `TypeError: unhashable type: 'dict'`

**Fix implemented**
The notebook now uses a safe dedup function:
- It converts dict/list cells to stable JSON strings **only for duplicate detection**
- Then drops exact duplicates without crashing

**Expected output**
- Prints: `Before: (...) After cleaning: (...)`
- Missing-value summary table showing 0 (or small) missing counts after fill.

---

## 3) Normalization (Min-Max and Z-score)

**What it does**
- Creates scaled columns for every sensor feature:
  - `<sensor>__minmax` in \(0..1\)
  - `<sensor>__zscore` standardized to mean 0 / std 1

**Why it matters**
- ML models and “unusualness” scoring work better with comparable scales.

**Expected output**
- `describe()` output for the scaled columns.

---

## 4) Correlation analysis (matrix + heatmap)

**What it does**
- Computes Pearson correlation between sensor variables.
- Displays a heatmap + correlation matrix table.

**Why it matters**
- Shows relationships like “turbidity and TDS move together”.
- Helps justify feature selection before ML.

**Expected output**
- A heatmap plot.
- A correlation matrix DataFrame.

---

## 5) Sensor data classification (point-level)

**What it does**
- Computes per-row:
  - `z_abs_max` = maximum absolute z-score across sensors
- Maps each row to a label using thresholds:
  - Normal if \(z_{max} < 1\)
  - Warning if \(1 \le z_{max} < 2\)
  - Critical if \(2 \le z_{max} < 3\)
  - Anomaly if \(z_{max} \ge 3\)

**Why it matters**
- This gives an explainable “risk level” per reading.

**Expected output**
- Label counts (`value_counts`)
- A bar plot showing class distribution
- A table of top extreme points (`z_abs_max` highest)

---

## 6) Data categorization & goal

**What it does**
- Documents the goal (practical choice: anomaly/risk detection).
- Explains why z-scores are used as a baseline classification method.

**Expected output**
- Markdown-only explanation section.

---

## 7) Data augmentation (bootstrap sampling with replacement)

**What it does**
- Expands your dataset by sampling rows **with replacement**.
- Stratifies by `label` to keep proportions similar.

**Why it matters**
- Helps when your dataset is small and you want to test pipelines.
- Not a replacement for real data, but useful for modeling experiments.

**Expected output**
- Prints original vs augmented sizes
- Shows label proportions

---

## 8) Summary statistics + grouped analysis

**What it does**
- Overall `.describe()` stats for sensor columns
- Grouped stats by `label`
- Grouped stats by device (if device column exists)
- Boxplots showing sensor distributions by label

**Expected output**
- Summary tables
- Boxplot figure

---

## 9) Encoding categorical labels

**What it does**
- Creates:
  - `label_code` (integer mapping)
  - `is_anomaly` (binary flag)

**Why it matters**
- Most ML models require numeric targets.

---

## 10) Correlation insights → feature selection

**What it does**
- Drops highly correlated features (default threshold \(|r| > 0.95\))
- Plots correlation heatmap again for selected features

**Why it matters**
- Reduces redundancy and multicollinearity.

---

## 11) Exploratory Data Analysis (EDA)

**What it does**
- If timestamps exist: line plots over time (optionally per first device)
- Pairplot on a sample to visualize class separation (can be slow)

**Expected output**
- Time-series plots (if `ts_col` exists)
- Pairplot figure

**If slow**
- Reduce pairplot sample size in the notebook.

---

## 12) Machine Learning (2 models)

**Models trained**
- Logistic Regression (scaled)
- Random Forest

**What it does**
- Splits dataset into train/test
- Trains both models
- Evaluates using:
  - Accuracy
  - Confusion matrix (heatmap)
  - Classification report (precision/recall/F1)

**Expected output**
- 2 evaluation blocks (one per model), each with a confusion matrix plot and report.

---

## 13) Decision logic implementation (rules + decision table)

**What it does**
- Implements a rule-based classifier using z-score thresholds (same idea as labeling)
- Compares rule-based predictions to ML predictions on the same test split

### Change made (bug fix): rule-based comparison when z-score columns are missing

You may see:
> `ValueError: Rule-based prediction requires z-score columns ...`

This happens when `selected_features` removes the `__zscore` columns.

**Fix implemented**
The rule-based predictor now:
- Uses `__zscore` columns if present
- Otherwise computes z-scores from raw sensor columns on the fly

It also builds `X_test_full = df_model.loc[X_test.index]` to ensure all needed columns are available.

**Expected output**
- Rule-based evaluation (accuracy, confusion matrix, report)
- A comparison table ranking Rule vs Logistic Regression vs Random Forest

---

## 15) Showing data whenever you catch it (live display helpers)

This section is for “whenever we catch data we can show them”.

### `process_pipeline_for_display(df_new)`
Runs:
- cleaning → scaling → point-level labeling
Returns a DataFrame with labels and `z_abs_max`.

### `plot_latest_window(df_labeled, window=200, device=None)`
Plots the latest `window` readings for each sensor and shows the most recent label.

### Change made (bug fix): RangeIndex `.tail()` crash

If there is no timestamp, the plot uses the DataFrame index for x-axis.
Originally it used `d.index.tail(window)` which fails on `RangeIndex`.

**Fix implemented**
- Uses `last = d.tail(window)` and `x = last.index` (works for any index).

### How to show the plot now
There is a “run now” cell that:
- enables `%matplotlib inline`
- builds `df_live`
- calls `plot_latest_window(df_live, window=200)`

**Expected output**
- A multi-panel line plot (one subplot per sensor column).

---

## Quick test checklist (run and verify)

Use this checklist to “test everything” in a practical way.

### A) Environment test
- Confirm Python packages are available:
  - `pandas`, `numpy`, `scikit-learn`, `matplotlib`, `seaborn`
  - `psycopg2` + `python-dotenv` (for Postgres loading)
  - `requests` (for HTTP fallback)

### B) Data load test
Run the first import/load cell.
- PASS if you see `df shape:` and a DataFrame preview.

### C) Cleaning test
Run the cleaning cell.
- PASS if it prints Before/After and does not crash with `unhashable type: 'dict'`.

### D) Scaling test
Run normalization cell.
- PASS if you see new columns like `flow_l_s__zscore` (names depend on your sensors).

### E) Correlation plot test
Run correlation section.
- PASS if a heatmap displays.

### F) Labeling test
Run classification section.
- PASS if `label` counts + distribution plot show up.

### G) Augmentation test
Run augmentation.
- PASS if dataset size increases and label proportions look reasonable.

### H) ML test
Run ML section.
- PASS if both models train and you see confusion matrices + classification reports.

### I) Rule vs ML decision logic test
Run decision logic section.
- PASS if rule-based evaluation runs (no z-score missing error).

### J) Live plot test
Run the “plot latest window” cell.
- PASS if multi-sensor line plots display.

---

## Troubleshooting (common issues)

### `df` is not defined
- The notebook will now auto-load `df` if possible.
- If it still fails:
  - Ensure `.env` has `DATABASE_URL`
  - Ensure Postgres is running
  - Or start backend on `http://localhost:4000`

### No plots appear
- Run the plotting cell that contains `%matplotlib inline`
- Ensure `matplotlib` and `seaborn` are installed

### Pairplot too slow
- Reduce sample size in the EDA cell (e.g., `min(300, len(eda_df))`)

