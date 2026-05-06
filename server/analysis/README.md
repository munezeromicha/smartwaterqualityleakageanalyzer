# Python Data Analysis (Implementation)

This folder is **part of the backend implementation** (`@server/analysis/`).

It loads readings from PostgreSQL (`sensor_readings`), performs:

- **Data cleaning & preparation** (type coercion, missing values, outlier removal)
- **Data augmentation** (bootstrap sampling with replacement)
- **Summary statistics** (`describe`)
- **Group analysis** (by `classification`)
- **Correlation analysis** (Pearson)
- **ML comparison** (Logistic Regression vs Random Forest) for:
  - `safe_water` (binary)
  - `leak_detected` (binary)

## Install Python dependencies

From repository root:

```cmd
python -m pip install -r server\\analysis\\requirements.txt
```

## Run analysis

Make sure `.env` has `DATABASE_URL=...`, then:

```cmd
set ANALYSIS_ROW_LIMIT=50000
set ANALYSIS_BOOTSTRAP_MULTIPLIER=2.0
python server\\analysis\\analyze.py
```

The report is written to:

- `server/analysis/report.latest.json`

