import json
import os
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from typing import Any, Dict, List, Tuple

import numpy as np
import pandas as pd
import psycopg2
from dotenv import load_dotenv
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.metrics import f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.ensemble import RandomForestClassifier


import utils.transport
import utils.session
# =========================
# Config
# =========================
# Load project .env (same one used by the Node backend), if present.
_repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
load_dotenv(os.path.join(_repo_root, ".env"), override=False)

DATABASE_URL = os.getenv("DATABASE_URL")
OUTPUT_PATH = os.getenv(
    "ANALYSIS_OUTPUT_PATH",
    os.path.join(os.path.dirname(__file__), "report.latest.json"),
)
ROW_LIMIT = int(os.getenv("ANALYSIS_ROW_LIMIT", "50000"))
BOOTSTRAP_MULTIPLIER = float(os.getenv("ANALYSIS_BOOTSTRAP_MULTIPLIER", "2.0"))
RANDOM_SEED = int(os.getenv("ANALYSIS_RANDOM_SEED", "20260423"))
DECISION_RECENT_N = int(os.getenv("ANALYSIS_DECISION_RECENT_N", "50"))
DECISION_LEAK_PROB_THRESHOLD = float(os.getenv("ANALYSIS_LEAK_PROB_THRESHOLD", "0.60"))
DECISION_SAFE_PROB_THRESHOLD = float(os.getenv("ANALYSIS_SAFE_PROB_THRESHOLD", "0.60"))

# Firmware-aligned thresholds (explicit business rules)
PH_MIN = float(os.getenv("RULE_PH_MIN", "6.5"))
PH_MAX = float(os.getenv("RULE_PH_MAX", "8.5"))
TURBIDITY_MAX_NTU = float(os.getenv("RULE_TURBIDITY_MAX_NTU", "5"))
TDS_MAX_PPM = float(os.getenv("RULE_TDS_MAX_PPM", "500"))
LEAK_FLOW_THRESHOLD_LS = float(os.getenv("RULE_LEAK_FLOW_THRESHOLD_LS", "0.05"))


@dataclass
class AnalysisReport:
    generated_at_utc: str
    row_count_source: int
    row_count_after_cleaning: int
    row_count_after_augmentation: int
    augmentation_multiplier: float
    summary_statistics: Dict[str, Any]
    group_statistics_by_class: Dict[str, Any]
    correlation_matrix: Dict[str, Any]
    outliers_removed: Dict[str, int]
    binary_indicators: Dict[str, Any]
    ml_results: Dict[str, Any]
    decision_logic: Dict[str, Any]
    notes: List[str]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def connect_pg():
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL is required.")
    return psycopg2.connect(DATABASE_URL)


def load_readings(limit: int) -> pd.DataFrame:
    sql = f"""
    SELECT
      id,
      sensor_id,
      sample_time_ms,
      recorded_at,
      flow_l_s,
      turbidity_ntu,
      tds_ppm,
      ph_value,
      classification,
      leak_detected,
      bad_water
    FROM sensor_readings
    ORDER BY recorded_at DESC
    LIMIT {int(limit)};
    """
    with connect_pg() as conn:
        df = pd.read_sql_query(sql, conn)
    # Keep chronological order for time-window reasoning
    if "recorded_at" in df.columns:
        df = df.sort_values("recorded_at").reset_index(drop=True)
    return df


def iqr_outlier_mask(series: pd.Series, k: float = 1.5) -> pd.Series:
    q1 = series.quantile(0.25)
    q3 = series.quantile(0.75)
    iqr = q3 - q1
    if iqr == 0:
        return pd.Series([False] * len(series), index=series.index)
    lo = q1 - k * iqr
    hi = q3 + k * iqr
    return (series < lo) | (series > hi)


def clean_and_prepare(df: pd.DataFrame) -> Tuple[pd.DataFrame, Dict[str, int]]:
    # Basic type fixes
    numeric_cols = ["flow_l_s", "turbidity_ntu", "tds_ppm", "ph_value"]
    for col in numeric_cols:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    df["leak_detected"] = df["leak_detected"].astype(bool)
    df["bad_water"] = df["bad_water"].astype(bool)
    df["classification"] = df["classification"].fillna("UNKNOWN").astype(str)

    # Remove rows missing core numerics
    before = len(df)
    df = df.dropna(subset=numeric_cols).copy()
    df = df.reset_index(drop=True)
    notes = {}
    notes["dropped_missing_core"] = max(0, before - len(df))

    # Outlier removal (IQR) on numeric sensor columns
    outliers_removed: Dict[str, int] = {}
    mask = pd.Series([False] * len(df), index=df.index)
    for col in numeric_cols:
        m = iqr_outlier_mask(df[col])
        outliers_removed[col] = int(m.sum())
        mask = mask | m
    df = df.loc[~mask].reset_index(drop=True)
    outliers_removed["total_rows_removed"] = int(mask.sum())

    return df, outliers_removed


def augment_bootstrap(df: pd.DataFrame, multiplier: float, seed: int) -> pd.DataFrame:
    """
    Data augmentation / transformation:
    - Bootstrap sampling WITH replacement, stratified by firmware classification patterns.
    - This increases dataset size while preserving the empirical distribution.
    """
    if multiplier <= 1.0:
        return df

    rng = np.random.default_rng(seed)
    target_size = int(round(len(df) * multiplier))
    if target_size <= len(df):
        return df

    # stratify by classification to keep class balance similar
    grouped = df.groupby("classification", dropna=False)
    parts = [df]
    remaining = target_size - len(df)

    # allocate extra samples proportional to group size
    group_sizes = grouped.size()
    total = group_sizes.sum()
    for cls, size in group_sizes.items():
        take = int(round((size / total) * remaining))
        if take <= 0:
            continue
        group_df = grouped.get_group(cls)
        idx = rng.integers(0, len(group_df), size=take)
        sample = group_df.iloc[idx].copy()
        sample["id"] = -1  # synthetic marker
        parts.append(sample)

    augmented = pd.concat(parts, ignore_index=True)
    return augmented.reset_index(drop=True)


def build_binary_indicators(df: pd.DataFrame) -> pd.DataFrame:
    """
    Convert categorical -> binary indicators (one-hot) to allow math/ML.
    We also create explicit binary labels the project cares about:
    - safe_water (target)
    - leak_detected (target)
    """
    df = df.copy()
    df["safe_water"] = (df["classification"] == "SAFE_WATER").astype(int)
    df["leak_label"] = df["leak_detected"].astype(int)
    return df


def summarize(df: pd.DataFrame) -> Dict[str, Any]:
    numeric_cols = ["flow_l_s", "turbidity_ntu", "tds_ppm", "ph_value"]
    return df[numeric_cols].describe().to_dict()


def group_stats(df: pd.DataFrame) -> Dict[str, Any]:
    numeric_cols = ["flow_l_s", "turbidity_ntu", "tds_ppm", "ph_value"]
    grouped = df.groupby("classification")[numeric_cols].agg(["count", "mean", "std", "min", "max"]).round(4)
    return json.loads(grouped.to_json())


def correlation(df: pd.DataFrame) -> Dict[str, Any]:
    cols = ["flow_l_s", "turbidity_ntu", "tds_ppm", "ph_value"]
    corr = df[cols].corr(method="pearson").round(4)
    return json.loads(corr.to_json())

def rule_bad_water(df: pd.DataFrame) -> pd.Series:
    return (df["ph_value"] < PH_MIN) | (df["ph_value"] > PH_MAX) | (df["turbidity_ntu"] > TURBIDITY_MAX_NTU) | (df["tds_ppm"] > TDS_MAX_PPM)


def rule_leak(df: pd.DataFrame) -> pd.Series:
    return df["flow_l_s"] > LEAK_FLOW_THRESHOLD_LS


def rule_classification(bad: pd.Series, leak: pd.Series) -> pd.Series:
    # same truth-table as firmware / src/lib/sensorData.ts
    out = np.where(~bad & ~leak, "SAFE_WATER", np.where(bad & ~leak, "BAD_WATER", np.where(~bad & leak, "LEAK_DETECTED", "CRITICAL_CONDITION")))
    return pd.Series(out)


def quality_use_recommendation(row: pd.Series) -> Dict[str, Any]:
    """
    Human-friendly water use decision.
    NOTE: This is a simple, explainable rule layer for the dashboard.
    """
    ph = float(row["ph_value"])
    turb = float(row["turbidity_ntu"])
    tds = float(row["tds_ppm"])
    leak = bool(row.get("leak_pred", False))
    safe = bool(row.get("safe_pred", False))

    reasons: List[str] = []

    # Infrastructure always wins
    if leak:
        return {
            "use": "DO_NOT_USE",
            "label": "Leakage detected",
            "why": ["Leak probability indicates leakage risk. Avoid use until fixed."],
        }

    # Chemistry gates
    if not safe:
        if ph < PH_MIN or ph > PH_MAX:
            reasons.append(f"pH out of range ({PH_MIN}–{PH_MAX})")
        if turb > TURBIDITY_MAX_NTU:
            reasons.append(f"Turbidity too high (> {TURBIDITY_MAX_NTU} NTU)")
        if tds > TDS_MAX_PPM:
            reasons.append(f"TDS too high (> {TDS_MAX_PPM} ppm)")
        return {
            "use": "DO_NOT_DRINK",
            "label": "Not safe to drink",
            "why": reasons or ["Water chemistry is predicted unsafe."],
        }

    # If safe: distinguish drinking vs cooking/other (stricter drink rules)
    drink_turb_max = float(os.getenv("RULE_TURBIDITY_DRINK_MAX_NTU", "1"))
    drink_tds_max = float(os.getenv("RULE_TDS_DRINK_MAX_PPM", "300"))
    drink_ph_min = float(os.getenv("RULE_PH_DRINK_MIN", str(PH_MIN)))
    drink_ph_max = float(os.getenv("RULE_PH_DRINK_MAX", str(PH_MAX)))

    drink_ok = (drink_ph_min <= ph <= drink_ph_max) and (turb <= drink_turb_max) and (tds <= drink_tds_max)
    if drink_ok:
        return {
            "use": "DRINK",
            "label": "Safe to drink",
            "why": [
                f"Within drink limits: pH {drink_ph_min}–{drink_ph_max}, turbidity ≤ {drink_turb_max} NTU, TDS ≤ {drink_tds_max} ppm.",
            ],
        }

    return {
        "use": "COOK_OR_WASH",
        "label": "Safe (cooking/washing) — drink with caution",
        "why": [
            "Predicted safe water, but not within stricter drink limits (turbidity/TDS).",
        ],
    }

def decision_table() -> List[Dict[str, str]]:
    return [
        {
            "if": f"(pH between {PH_MIN}–{PH_MAX}) AND (turbidity ≤ {TURBIDITY_MAX_NTU} NTU) AND (TDS ≤ {TDS_MAX_PPM} ppm) AND (flow ≤ {LEAK_FLOW_THRESHOLD_LS} L/s)",
            "then_class": "SAFE_WATER",
            "then_action": "OPEN_VALVE + NO_ALERT",
            "why": "Water chemistry looks OK and flow does not suggest a leak.",
        },
        {
            "if": f"(flow > {LEAK_FLOW_THRESHOLD_LS} L/s) AND (chemistry is OK)",
            "then_class": "LEAK_DETECTED",
            "then_action": "CLOSE_VALVE + LEAK_ALERT",
            "why": "Leak-style flow even if water quality still looks OK.",
        },
        {
            "if": f"(chemistry is NOT OK) AND (flow ≤ {LEAK_FLOW_THRESHOLD_LS} L/s)",
            "then_class": "BAD_WATER",
            "then_action": "OPEN_VALVE + WATER_QUALITY_ALERT",
            "why": "Water is out of limits but flow does not look like a leak.",
        },
        {
            "if": f"(chemistry is NOT OK) AND (flow > {LEAK_FLOW_THRESHOLD_LS} L/s)",
            "then_class": "CRITICAL_CONDITION",
            "then_action": "CLOSE_VALVE + CRITICAL_ALERT",
            "why": "Both safety and infrastructure signals are bad at once.",
        },
    ]


def run_models(df: pd.DataFrame) -> Dict[str, Any]:
    """
    ML models: compare a simple linear model vs a non-linear model.
    Targets:
    - safe_water (binary)
    - leak_label (binary)
    """
    results: Dict[str, Any] = {}

    feature_cols = ["flow_l_s", "turbidity_ntu", "tds_ppm", "ph_value", "sensor_id"]
    X = df[feature_cols].copy()

    cat_features = ["sensor_id"]
    num_features = ["flow_l_s", "turbidity_ntu", "tds_ppm", "ph_value"]

    preprocessor = ColumnTransformer(
        transformers=[
            ("num", Pipeline([("imputer", SimpleImputer(strategy="median")), ("scaler", StandardScaler())]), num_features),
            ("cat", Pipeline([("imputer", SimpleImputer(strategy="most_frequent")), ("onehot", OneHotEncoder(handle_unknown="ignore"))]), cat_features),
        ]
    )

    def evaluate(target_col: str, target_name: str) -> Dict[str, Any]:
        y = df[target_col].astype(int)
        if y.nunique() < 2:
            return {
                "error": f"Target '{target_name}' has only one class in the current dataset; cannot train a classifier.",
            }

        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=RANDOM_SEED, stratify=y)

        models = {
            "logistic_regression": LogisticRegression(max_iter=500),
            "random_forest": RandomForestClassifier(n_estimators=250, random_state=RANDOM_SEED),
        }

        out: Dict[str, Any] = {}
        for name, clf in models.items():
            pipe = Pipeline([("prep", preprocessor), ("clf", clf)])
            pipe.fit(X_train, y_train)
            pred = pipe.predict(X_test)
            # Positive-class F1 is useful for “event” labels like leak/safe
            f1_pos = float(round(f1_score(y_test, pred, pos_label=1), 4))
            out[name] = {
                "accuracy": float(round(accuracy_score(y_test, pred), 4)),
                "f1_pos": f1_pos,
                "confusion_matrix": confusion_matrix(y_test, pred).tolist(),
                "classification_report": classification_report(y_test, pred, output_dict=True),
            }
        return out

    results["safe_water_prediction"] = evaluate("safe_water", "safe_water")
    results["leak_prediction"] = evaluate("leak_label", "leak_detected")
    return results


def choose_best_model(task_results: Dict[str, Any]) -> Dict[str, Any]:
    """
    Pick best model for decision making.
    Rule: choose higher positive-class F1; tie-breaker by accuracy.
    """
    best = None
    for name, metrics in task_results.items():
        if not isinstance(metrics, dict):
            continue
        score = (float(metrics.get("f1_pos", 0.0)), float(metrics.get("accuracy", 0.0)))
        if best is None or score > best["score"]:
            best = {"model": name, "score": score, "f1_pos": score[0], "accuracy": score[1]}
    return best or {"model": None, "f1_pos": 0.0, "accuracy": 0.0}


def train_pipelines_for_decisions(df: pd.DataFrame) -> Dict[str, Any]:
    """
    Train pipelines on ALL cleaned data (after augmentation decision is separate).
    We train on df (not augmented) to reduce overfitting on duplicated bootstrap samples.
    """
    feature_cols = ["flow_l_s", "turbidity_ntu", "tds_ppm", "ph_value", "sensor_id"]
    X = df[feature_cols].copy()

    cat_features = ["sensor_id"]
    num_features = ["flow_l_s", "turbidity_ntu", "tds_ppm", "ph_value"]

    preprocessor = ColumnTransformer(
        transformers=[
            ("num", Pipeline([("imputer", SimpleImputer(strategy="median")), ("scaler", StandardScaler())]), num_features),
            ("cat", Pipeline([("imputer", SimpleImputer(strategy="most_frequent")), ("onehot", OneHotEncoder(handle_unknown="ignore"))]), cat_features),
        ]
    )

    def build_clf(name: str):
        if name == "logistic_regression":
            return LogisticRegression(max_iter=500)
        if name == "random_forest":
            return RandomForestClassifier(n_estimators=250, random_state=RANDOM_SEED)
        raise ValueError(f"Unknown model {name}")

    def fit_for(target_col: str, model_name: str) -> Pipeline:
        y = df[target_col].astype(int)
        pipe = Pipeline([("prep", preprocessor), ("clf", build_clf(model_name))])
        pipe.fit(X, y)
        return pipe

    return {"fit_for": fit_for, "feature_cols": feature_cols}


def predict_prob(pipe: Pipeline, X: pd.DataFrame) -> np.ndarray:
    if hasattr(pipe, "predict_proba"):
        return pipe.predict_proba(X)[:, 1]
    # fallback: hard predictions as probabilities
    return pipe.predict(X).astype(float)


def build_decision_logic(df_clean: pd.DataFrame, ml_results: Dict[str, Any]) -> Dict[str, Any]:
    """
    Combine:
    - explicit rule table (If-Then)
    - best model selection (per task)
    - actionable recommendations on recent readings (rule vs ML)
    """
    rules_bad = rule_bad_water(df_clean)
    rules_leak = rule_leak(df_clean)
    rules_class = rule_classification(rules_bad, rules_leak)

    # Compare rule-computed labels with stored labels
    stored_class = df_clean["classification"].astype(str)
    stored_leak = df_clean["leak_detected"].astype(bool)
    stored_safe = (stored_class == "SAFE_WATER")

    mismatch_class_rate = float(round((rules_class != stored_class).mean(), 4))
    mismatch_leak_rate = float(round((rules_leak != stored_leak).mean(), 4))
    mismatch_safe_rate = float(round(((~rules_bad & ~rules_leak) != stored_safe).mean(), 4))

    safe_best = choose_best_model(ml_results.get("safe_water_prediction", {}))
    leak_best = choose_best_model(ml_results.get("leak_prediction", {}))

    trainer = train_pipelines_for_decisions(df_clean)
    fit_for = trainer["fit_for"]
    feature_cols = trainer["feature_cols"]

    safe_pipe = fit_for("safe_water", safe_best["model"]) if safe_best["model"] else None
    leak_pipe = fit_for("leak_label", leak_best["model"]) if leak_best["model"] else None

    recent = df_clean.tail(DECISION_RECENT_N).copy()
    X_recent = recent[feature_cols].copy()

    safe_prob = predict_prob(safe_pipe, X_recent) if safe_pipe is not None else np.zeros(len(recent))
    leak_prob = predict_prob(leak_pipe, X_recent) if leak_pipe is not None else np.zeros(len(recent))

    safe_pred = safe_prob >= DECISION_SAFE_PROB_THRESHOLD
    leak_pred = leak_prob >= DECISION_LEAK_PROB_THRESHOLD

    ml_class = rule_classification(~safe_pred, leak_pred)  # if not safe => treat as "bad water" for class table

    def action_from(cls: str) -> str:
        if cls == "SAFE_WATER":
            return "OPEN_VALVE + NO_ALERT"
        if cls == "LEAK_DETECTED":
            return "CLOSE_VALVE + LEAK_ALERT"
        if cls == "BAD_WATER":
            return "OPEN_VALVE + WATER_QUALITY_ALERT"
        return "CLOSE_VALVE + CRITICAL_ALERT"

    rows = []
    for i in range(len(recent)):
        rid = int(recent.iloc[i]["id"]) if str(recent.iloc[i]["id"]).isdigit() else recent.iloc[i]["id"]
        recorded_at = str(recent.iloc[i]["recorded_at"])
        rule_cls = str(rules_class.iloc[len(df_clean) - len(recent) + i])
        ml_cls = str(ml_class.iloc[i])
        row = {
            "id": rid,
            "recorded_at": recorded_at,
            "sensor_id": str(recent.iloc[i]["sensor_id"]),
            "flow_l_s": float(recent.iloc[i]["flow_l_s"]),
            "turbidity_ntu": float(recent.iloc[i]["turbidity_ntu"]),
            "tds_ppm": float(recent.iloc[i]["tds_ppm"]),
            "ph_value": float(recent.iloc[i]["ph_value"]),
            "stored_classification": str(recent.iloc[i]["classification"]),
            "rule_classification": rule_cls,
            "ml_classification": ml_cls,
            "rule_action": action_from(rule_cls),
            "ml_action": action_from(ml_cls),
            "safe_prob": float(round(float(safe_prob[i]), 4)),
            "leak_prob": float(round(float(leak_prob[i]), 4)),
            "safe_pred": bool(safe_pred[i]),
            "leak_pred": bool(leak_pred[i]),
            "disagrees_with_stored": bool(ml_cls != str(recent.iloc[i]["classification"])),
        }
        row["quality_use"] = quality_use_recommendation(pd.Series(row))
        rows.append(row)

    return {
        "business_rules": {
            "thresholds": {
                "ph_min": PH_MIN,
                "ph_max": PH_MAX,
                "turbidity_max_ntu": TURBIDITY_MAX_NTU,
                "tds_max_ppm": TDS_MAX_PPM,
                "leak_flow_threshold_l_s": LEAK_FLOW_THRESHOLD_LS,
            },
            "decision_table": decision_table(),
        },
        "model_selection": {
            "safe_water": safe_best,
            "leak_detected": leak_best,
            "probability_thresholds": {
                "safe_water": DECISION_SAFE_PROB_THRESHOLD,
                "leak_detected": DECISION_LEAK_PROB_THRESHOLD,
            },
        },
        "evaluation_against_stored_labels": {
            "mismatch_classification_rate": mismatch_class_rate,
            "mismatch_leak_rate": mismatch_leak_rate,
            "mismatch_safe_rate": mismatch_safe_rate,
        },
        "recent_recommendations": rows,
    }


def main():
    df0 = load_readings(ROW_LIMIT)
    source_count = int(len(df0))

    if source_count == 0:
        report = AnalysisReport(
            generated_at_utc=utc_now_iso(),
            row_count_source=0,
            row_count_after_cleaning=0,
            row_count_after_augmentation=0,
            augmentation_multiplier=BOOTSTRAP_MULTIPLIER,
            summary_statistics={},
            group_statistics_by_class={},
            correlation_matrix={},
            outliers_removed={},
            binary_indicators={},
            ml_results={},
            notes=["No rows found in sensor_readings. Seed or ingest live data first."],
        )
        with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
            json.dump(asdict(report), f, indent=2)
        return

    df1, outliers_removed = clean_and_prepare(df0)
    df2 = build_binary_indicators(df1)
    df3 = augment_bootstrap(df2, BOOTSTRAP_MULTIPLIER, RANDOM_SEED)

    ml = run_models(df3)
    decision = build_decision_logic(df2, ml)

    report = AnalysisReport(
        generated_at_utc=utc_now_iso(),
        row_count_source=source_count,
        row_count_after_cleaning=int(len(df2)),
        row_count_after_augmentation=int(len(df3)),
        augmentation_multiplier=BOOTSTRAP_MULTIPLIER,
        summary_statistics=summarize(df3),
        group_statistics_by_class=group_stats(df3),
        correlation_matrix=correlation(df3),
        outliers_removed=outliers_removed,
        binary_indicators={
            "safe_water": "1 if classification == SAFE_WATER else 0",
            "leak_label": "1 if leak_detected == true else 0",
            "sensor_id_one_hot": "OneHotEncoder(sensor_id)",
        },
        ml_results=ml,
        decision_logic=decision,
        notes=[
            "Augmentation uses bootstrap sampling WITH replacement, stratified by classification.",
            "Outliers are removed via IQR on flow_l_s, turbidity_ntu, tds_ppm, ph_value.",
            "Targets are binary: safe_water and leak_detected, per project request.",
            "Models compared: LogisticRegression vs RandomForestClassifier.",
            "Decision logic includes an explicit rule decision table plus best-model selection per task.",
        ],
    )

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(asdict(report), f, indent=2)


if __name__ == "__main__":
    main()

