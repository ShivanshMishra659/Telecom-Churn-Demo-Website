"""
Hardened Flask live ML inference API for the Telecom Churn & Retention Demo.

Endpoints:
  GET  /api/health       - Status & model metadata
  POST /api/predict      - Score a single subscriber (returns live SHAP local drivers!)
  POST /api/score-batch  - Score an uploaded CSV (up to 500 accounts, 2 MB max)
"""

from __future__ import annotations

import io
import json
import math
import os
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from flask import Flask, jsonify, request
from flask_cors import CORS

ROOT = Path(__file__).resolve().parents[1]
ART_DIR = ROOT / "api" / "artifacts"
sys.path.insert(0, str(ROOT / "ml"))

from train_and_export import assign_play_id, engineer_features, recalibrate_prob  # noqa: E402

MAX_CSV_BYTES = 2 * 1024 * 1024  # 2 MB
MAX_BATCH_ROWS = 500

PLAY_INFO = {
    1: {
        "name": "Household Bundle Save",
        "offer": "Offer multi-line retention credit & shared data perk to halt family contagion.",
        "rule": "has_inactive_hh_line = 1",
    },
    2: {
        "name": "Early Device Upgrade",
        "offer": "Deploy subsidized handset trade-in & 24m loyalty lock-in before aging fatigue.",
        "rule": "eqpdays >= 365 days",
    },
    3: {
        "name": "Plan Right-Sizing + ASL",
        "offer": "Migrate to flat-rate bucket & enable Account Spending Limit guardrail.",
        "rule": "overage_rev_share > 20%",
    },
    4: {
        "name": "Proactive Usage-Drop Care",
        "offer": "Trigger concierge outreach & service diagnostics for silent disengagement.",
        "rule": "Remaining priority accounts",
    },
}

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_CSV_BYTES

# Explicit CORS allowlist (override with comma-separated ALLOWED_ORIGINS env var)
raw_origins = os.environ.get(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
)
allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]
CORS(app, resources={r"/api/*": {"origins": allowed_origins}})


@app.after_request
def add_security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.errorhandler(413)
def payload_too_large(_err):
    return jsonify({"error": "CSV file exceeds the 2 MB upload limit."}), 413


@app.errorhandler(500)
def internal_error(_err):
    return jsonify({"error": "An internal scoring error occurred."}), 500


MODEL = joblib.load(ART_DIR / "model_hgb.joblib")
with open(ART_DIR / "metadata.json", encoding="utf-8") as f:
    META = json.load(f)

EXPLAINER = None
try:
    import shap

    EXPLAINER = shap.TreeExplainer(MODEL.named_steps["clf"])
except Exception:
    EXPLAINER = None


def sanitize_csv_cell(value: object) -> str:
    """Prevent spreadsheet formula injection (CWE-1236) in exported strings."""
    s = str(value)
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


def parse_finite_float(value: object, default: float | None = None) -> float | None:
    try:
        num = float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default
    return num if math.isfinite(num) else default


def build_feature_row(payload: dict) -> pd.DataFrame:
    """Build a complete single-row DataFrame filled with training medians/modes."""
    row: dict[str, object] = {}
    for c in META["numCols"]:
        val = META["numMedians"].get(c)
        row[c] = np.nan if val is None else float(val)
    for c in META["catCols"]:
        row[c] = META["catModes"].get(c, "Missing")

    for k, v in payload.items():
        if v is None or v == "":
            continue
        if k in META["numCols"]:
            parsed = parse_finite_float(v)
            if parsed is not None:
                row[k] = float(np.clip(parsed, -1e6, 1e7))
        elif k in META["catCols"]:
            row[k] = str(v)[:64]

    df = pd.DataFrame([row])
    df = engineer_features(df)
    return df[META["numCols"] + META["catCols"]]


def compute_decile(prob: float) -> int:
    edges = META["decileEdges"]
    return int(np.clip(10 - np.searchsorted(edges[1:-1], prob, side="right"), 1, 10))


def explain_row(df_row: pd.DataFrame) -> list[dict]:
    if EXPLAINER is None:
        return []
    X_trans = MODEL.named_steps["prep"].transform(df_row)
    X_df = pd.DataFrame(X_trans, columns=META["featureOrder"])
    vals = EXPLAINER.shap_values(X_df)
    if isinstance(vals, list):
        vals = vals[1]
    sv = np.asarray(vals)[0]
    top_idx = np.argsort(np.abs(sv))[::-1][:8]
    out = []
    for i in top_idx:
        fname = META["featureOrder"][i]
        info = META["featureLevers"].get(fname, {"label": fname, "lever": ""})
        val = X_df.iloc[0, i]
        out.append({
            "feature": fname,
            "label": info["label"],
            "impact": round(float(sv[i]), 4),
            "value": None if pd.isna(val) else round(float(val), 3),
            "lever": info["lever"],
        })
    return out


@app.get("/api/health")
def health():
    return jsonify({
        "status": "ok",
        "modelName": META["modelName"],
        "rocAuc": META["rocAuc"],
        "hasShap": EXPLAINER is not None,
        "p0": round(META["p0"], 6),
        "piRealDefault": META["piRealDefault"],
    })


@app.post("/api/predict")
def predict():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Invalid JSON object payload."}), 400

    pi_raw = parse_finite_float(payload.get("piReal"), META["piRealDefault"])
    pi_real = float(np.clip(pi_raw if pi_raw is not None else META["piRealDefault"], 0.001, 0.25))

    df_row = build_feature_row(payload)
    p_sample = float(MODEL.predict_proba(df_row)[0, 1])
    p_real = float(recalibrate_prob(p_sample, META["p0"], pi_real))
    decile = compute_decile(p_sample)

    r = df_row.iloc[0]
    rev_clean = float(max(0.0, r["rev_Mean"]) if pd.notna(r["rev_Mean"]) else 0.0)
    play_id = int(assign_play_id(r))
    in_priority = bool(rev_clean >= META["arpuCut"] and p_sample >= META["riskCut"])

    ltv_12m = rev_clean * 12 * 0.65
    expected_loss = ltv_12m * (1 - (1 - p_real) ** 12)

    return jsonify({
        "pSample": round(p_sample, 4),
        "pReal": round(p_real, 4),
        "decile": decile,
        "inPriorityQuadrant": in_priority,
        "revClean": round(rev_clean, 2),
        "overageRevShare": round(float(r["overage_rev_share"]), 4),
        "dropBlockRate": round(float(r["drop_block_rate"]), 4),
        "inactiveHhLines": int(r["inactive_hh_lines"]),
        "ltv12m": round(ltv_12m, 2),
        "expectedAnnualLoss": round(expected_loss, 2),
        "play": {"id": play_id, **PLAY_INFO[play_id]},
        "shapDrivers": explain_row(df_row),
        "source": "live_api",
    })


@app.post("/api/score-batch")
def score_batch():
    if "file" not in request.files:
        return jsonify({"error": "Upload a CSV file under form field 'file'."}), 400

    f = request.files["file"]
    filename = (f.filename or "").lower()
    if not filename.endswith(".csv"):
        return jsonify({"error": "Only .csv files are accepted."}), 400

    raw_bytes = f.read(MAX_CSV_BYTES + 1)
    if len(raw_bytes) > MAX_CSV_BYTES:
        return jsonify({"error": "CSV file exceeds the 2 MB upload limit."}), 413

    try:
        content = raw_bytes.decode("utf-8", errors="replace")
        raw_df = pd.read_csv(io.StringIO(content)).head(MAX_BATCH_ROWS)
    except Exception:
        return jsonify({"error": "Could not parse uploaded CSV file."}), 400

    if raw_df.empty:
        return jsonify({"error": "Uploaded CSV contains no rows."}), 400

    pi_raw = parse_finite_float(request.form.get("piReal"), META["piRealDefault"])
    pi_real = float(np.clip(pi_raw if pi_raw is not None else META["piRealDefault"], 0.001, 0.25))

    rows = []
    for _, rec in raw_df.iterrows():
        base: dict[str, object] = {}
        for c in META["numCols"]:
            v = META["numMedians"].get(c)
            base[c] = np.nan if v is None else float(v)
        for c in META["catCols"]:
            base[c] = META["catModes"].get(c, "Missing")
        for c in raw_df.columns:
            if c in base and pd.notna(rec[c]):
                if c in META["numCols"]:
                    parsed = parse_finite_float(rec[c])
                    if parsed is not None:
                        base[c] = float(np.clip(parsed, -1e6, 1e7))
                else:
                    base[c] = str(rec[c])[:64]
        rows.append(base)

    df_in = engineer_features(pd.DataFrame(rows))[META["numCols"] + META["catCols"]]
    probs = MODEL.predict_proba(df_in)[:, 1]

    out_rows = []
    for i, p_sample in enumerate(probs):
        p_real = float(recalibrate_prob(p_sample, META["p0"], pi_real))
        r = df_in.iloc[i]
        play_id = int(assign_play_id(r))
        cid_raw = raw_df.iloc[i]["Customer_ID"] if "Customer_ID" in raw_df.columns else i + 1
        cid_str = str(cid_raw)[:64]
        cid_out: int | str = int(cid_str) if cid_str.isdigit() else sanitize_csv_cell(cid_str)
        rev_val = float(max(0.0, r["rev_Mean"]) if pd.notna(r["rev_Mean"]) else 0.0)
        out_rows.append({
            "Customer_ID": cid_out,
            "rev_Mean": round(rev_val, 2),
            "pSample": round(float(p_sample), 4),
            "pReal": round(p_real, 4),
            "decile": compute_decile(float(p_sample)),
            "inPriority": bool(rev_val >= META["arpuCut"] and p_sample >= META["riskCut"]),
            "playId": play_id,
            "playName": PLAY_INFO[play_id]["name"],
        })

    out_rows.sort(key=lambda x: x["pSample"], reverse=True)
    return jsonify({"count": len(out_rows), "results": out_rows})


if __name__ == "__main__":
    print(f"Serving hardened {META['modelName']} scoring API on http://127.0.0.1:5001 (SHAP={EXPLAINER is not None})")
    app.run(host="127.0.0.1", port=5001, debug=False)
