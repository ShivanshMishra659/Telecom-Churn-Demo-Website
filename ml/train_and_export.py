"""
Deterministic ML Pipeline & Static Artifact Exporter for
Telecom Churn Prediction & Retention Targeting (GCI World 2026).

Reproduces Churn_for_Company_A.ipynb on 100,000 accounts:
  - Data audit & cleaning (eqpdays < 0 -> NaN, has_neg_billing, demo_missing_cnt)
  - 15 domain-engineered features (100 -> 115 columns)
  - Statistical EDA (Mann-Whitney U, Chi-square, ARPU quintiles, driver panels)
  - Model comparison: Logistic Regression, Random Forest, HistGradientBoosting
  - 3-fold Stratified CV stability check on HistGradientBoosting
  - Exact SHAP TreeExplainer global summary, beeswarm distribution & local drivers
    (falls back cleanly to ROC-AUC permutation importance if shap is unavailable)
  - Saerens et al. (2002) prior-odds recalibration (p0 ~ 0.4956 -> pi_real = 0.015)
  - Priority Quadrant targeting (top 40% ARPU & top 20% risk), 4 retention plays
  - CFO-grade 3-scenario ROI unit economics

Outputs:
  - web/public/data/summary.json
  - web/public/data/eda.json
  - web/public/data/models.json
  - web/public/data/explainability.json
  - web/public/data/targeting.json
  - api/artifacts/model_hgb.joblib
  - api/artifacts/metadata.json
"""

from __future__ import annotations

import json
import os
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")

import joblib
import numpy as np
import pandas as pd
from scipy import stats
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    f1_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder, StandardScaler

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
WEB_DATA_DIR = ROOT / "web" / "public" / "data"
API_ART_DIR = ROOT / "api" / "artifacts"

WEB_DATA_DIR.mkdir(parents=True, exist_ok=True)
API_ART_DIR.mkdir(parents=True, exist_ok=True)

DEMO_COLS = [
    "income", "adults", "lor", "ownrent",
    "dwlltype", "dwllsize", "HHstatin", "numbcars",
]

ENGINEERED_FEATURES = {
    "has_neg_billing": ("Billing & Audit", "Flags negative monthly revenue or MRC billing credits."),
    "demo_missing_cnt": ("Billing & Audit", "Count of missing InfoBase demographic fields (0–8)."),
    "overage_rev_share": ("Bill Shock", "Overage fees as a share of total monthly revenue."),
    "overage_mou_share": ("Bill Shock", "Overage minutes as a share of total minutes of use."),
    "rev_per_mou": ("Bill Shock", "Effective revenue per minute of use ($/MOU)."),
    "drop_block_rate": ("Network Friction", "Dropped + blocked calls divided by total attempts."),
    "completion_rate": ("Network Friction", "Completed calls divided by total attempts."),
    "custcare_intensity": ("Network Friction", "Customer care calls normalized by call attempts."),
    "inactive_hh_lines": ("Household Contagion", "Total household lines minus active lines (uniqsubs - actvsubs)."),
    "has_inactive_hh_line": ("Household Contagion", "Binary indicator that at least one household line churned."),
    "eqp_tenure_ratio": ("Handset Lifecycle", "Device age relative to total account tenure."),
    "rev_trend_3v6": ("Momentum (3m vs 6m)", "3-month vs 6-month revenue percentage trajectory."),
    "mou_trend_3v6": ("Momentum (3m vs 6m)", "3-month vs 6-month usage (MOU) percentage trajectory."),
    "log_rev_Mean": ("Log Transform", "Log(1 + revenue) stabilizing heavy-tailed billing."),
    "log_mou_Mean": ("Log Transform", "Log(1 + MOU) stabilizing heavy-tailed usage."),
}

FEATURE_LEVERS = {
    "eqpdays": ("Handset Age (days)", "Trigger early trade-in / device upgrade offer before 12–18m fatigue."),
    "months": ("Account Tenure (months)", "Tailor loyalty perks around high-risk tenure transition windows."),
    "mou_Mean": ("Monthly Minutes (MOU)", "Detect silent disengagement and deploy usage-drop care."),
    "change_mou": ("MoM Usage Change", "Flag sudden usage drops with proactive check-in SMS/calls."),
    "change_rev": ("MoM Revenue Change", "Audit sudden billing spikes or plan downgrades in real time."),
    "totmrc_Mean": ("Monthly Recurring Charge", "Review base plan competitiveness against market tiers."),
    "rev_Mean": ("Monthly ARPU ($)", "Prioritize high-value accounts in the retention budget."),
    "ovrrev_Mean": ("Overage Fee ($/mo)", "Proactively right-size plans to eliminate bill shock."),
    "overage_rev_share": ("Overage Revenue Share", "Offer unlimited/larger bucket + Spending Limit safety net."),
    "overage_mou_share": ("Overage Minutes Share", "Move heavy overage callers to flat-rate voice bundles."),
    "rev_per_mou": ("Effective $/MOU", "Spot overpaying low-usage accounts before competitors do."),
    "drop_vce_Mean": ("Dropped Voice Calls", "Route chronic drop zones to network ops & offer credit."),
    "drop_block_rate": ("Drop/Block Rate", "Pair service recovery credits with Wi-Fi calling setup."),
    "completion_rate": ("Call Completion Rate", "Monitor RF quality degradation per market area."),
    "custcare_Mean": ("Care Call Frequency", "Trigger supervisor callback after repeat support tickets."),
    "custcare_intensity": ("Care Intensity", "Escalate high-friction accounts to specialist save desk."),
    "asl_flag": ("Account Spending Limit", "Promote opt-in ASL guardrail (-10.0 pp churn reduction)."),
    "has_inactive_hh_line": ("Inactive HH Line", "Deploy household bundle win-back before contagion spreads."),
    "inactive_hh_lines": ("Lost HH Lines Count", "Offer multi-line retention discount tied to active seats."),
    "eqp_tenure_ratio": ("Device/Tenure Ratio", "Identify aging handsets outliving customer contracts."),
    "rev_trend_3v6": ("3m vs 6m Rev Trend", "Detect eroding spend trajectory two billing cycles early."),
    "mou_trend_3v6": ("3m vs 6m MOU Trend", "Prioritize accounts with >20% 3-month usage decline."),
    "avg3mou": ("3-Mo Avg MOU", "Capture short-term engagement baseline vs historical norm."),
    "avg6mou": ("6-Mo Avg MOU", "Anchor medium-term usage trend for drop detection."),
    "avg3rev": ("3-Mo Avg Revenue", "Identify recent billing drift prior to churn decision."),
    "avg6rev": ("6-Mo Avg Revenue", "Track structural ARPU stability across half-year window."),
    "hnd_price": ("Handset Price ($)", "Segment subsidy budget by premium vs value device tier."),
    "uniqsubs": ("Household Line Count", "Flag high-value family accounts for bundled protection."),
    "actvsubs": ("Active HH Lines", "Preserve multi-line lock-in via shared data incentives."),
    "refurb_new": ("Refurb vs New Device", "Track reliability churn on refurbished handset cohorts."),
    "demo_missing_cnt": ("Profile Missingness", "Treat thin InfoBase records as higher-uncertainty risk."),
    "log_mou_Mean": ("Log Usage (MOU)", "Stabilized usage signal separating low vs heavy callers."),
    "log_rev_Mean": ("Log Revenue ($)", "Stabilized ARPU signal for bill sensitivity calibration."),
    "lor": ("Length of Residence", "Demographic stability proxy for household retention."),
    "income": ("Household Income", "Align offer framing (value plan vs flagship upgrade)."),
    "models": ("Device Model Count", "Monitor multi-swap accounts for unresolved hardware issues."),
    "phones": ("Total Handsets Used", "Detect frequent device churners needing upgrade care."),
    "peak_vce_Mean": ("Peak Voice Calls", "Identify business-hour users sensitive to coverage gaps."),
    "opk_vce_Mean": ("Off-Peak Voice Calls", "Segment personal/evening callers for promo bundles."),
    "mou_cvce_Mean": ("Completed Voice MOU", "Measure core voice utility anchoring subscriber stickiness."),
    "mou_rvce_Mean": ("Received Voice MOU", "Proxy incoming network/social ties reducing defection."),
    "inonemin_Mean": ("In-Network Minutes", "Leverage community calling effects in family plans."),
    "totcalls": ("Lifetime Calls", "Distinguish veteran loyalists from low-habit accounts."),
    "totmou": ("Lifetime Minutes", "Weight long-term engagement in retention prioritization."),
    "totrev": ("Lifetime Revenue", "Highlight total relationship value on save-desk screen."),
    "adjrev": ("Adjusted Lifetime Rev", "Track net billed revenue excluding credits/adjustments."),
    "adjqty": ("Adjusted Lifetime Calls", "Normalized call volume for long-tenured accounts."),
    "avgrev": ("Avg Lifetime ARPU", "Compare current bill against lifetime spend anchor."),
    "avgmou": ("Avg Lifetime MOU", "Spot structural usage decline from long-run average."),
    "avgqty": ("Avg Lifetime Calls", "Detect gradual disengagement in calling frequency."),
}


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """Apply exact notebook cleaning and 15 engineered features."""
    out = df.copy()

    if "eqpdays" in out.columns:
        out.loc[out["eqpdays"] < 0, "eqpdays"] = np.nan

    rev_mean = out["rev_Mean"] if "rev_Mean" in out.columns else pd.Series(0.0, index=out.index)
    totmrc = out["totmrc_Mean"] if "totmrc_Mean" in out.columns else pd.Series(0.0, index=out.index)
    out["has_neg_billing"] = ((rev_mean < 0) | (totmrc < 0)).astype(int)

    present_demo = [c for c in DEMO_COLS if c in out.columns]
    out["demo_missing_cnt"] = out[present_demo].isna().sum(axis=1) if present_demo else 0

    rev_pos = rev_mean.clip(lower=0)
    mou_mean = out["mou_Mean"].fillna(0)
    ovrrev = out["ovrrev_Mean"].fillna(0)
    ovrmou = out["ovrmou_Mean"].fillna(0)
    attempt = out["attempt_Mean"].fillna(0)
    drop_blk = out["drop_blk_Mean"].fillna(0)
    complete = out["complete_Mean"].fillna(0)
    custcare = out["custcare_Mean"].fillna(0)
    uniqsubs = out["uniqsubs"].fillna(1)
    actvsubs = out["actvsubs"].fillna(1)
    months = out["months"].fillna(0)
    avg3rev = out["avg3rev"].fillna(0)
    avg6rev = out["avg6rev"].fillna(0)
    avg3mou = out["avg3mou"].fillna(0)
    avg6mou = out["avg6mou"].fillna(0)

    out["overage_rev_share"] = np.clip(np.where(rev_pos > 0, ovrrev / rev_pos, 0.0), 0, 1)
    out["overage_mou_share"] = np.clip(np.where(mou_mean > 0, ovrmou / mou_mean, 0.0), 0, 1)
    out["rev_per_mou"] = np.clip(np.where(mou_mean > 0, rev_pos / mou_mean, np.nan), 0, 10)

    out["drop_block_rate"] = np.clip(np.where(attempt > 0, drop_blk / attempt, 0.0), 0, 1)
    out["completion_rate"] = np.clip(np.where(attempt > 0, complete / attempt, 0.0), 0, 1)
    out["custcare_intensity"] = np.where(attempt > 0, custcare / (attempt + 1), 0.0)

    out["inactive_hh_lines"] = (uniqsubs - actvsubs).clip(lower=0)
    out["has_inactive_hh_line"] = (out["inactive_hh_lines"] > 0).astype(int)
    out["eqp_tenure_ratio"] = np.where(months > 0, out["eqpdays"] / (months * 30.4), np.nan)

    out["rev_trend_3v6"] = np.clip(np.where(avg6rev > 0, (avg3rev - avg6rev) / avg6rev, 0.0), -1, 5)
    out["mou_trend_3v6"] = np.clip(np.where(avg6mou > 0, (avg3mou - avg6mou) / avg6mou, 0.0), -1, 5)

    out["log_rev_Mean"] = np.log1p(rev_pos)
    out["log_mou_Mean"] = np.log1p(mou_mean.clip(lower=0))
    return out


def recalibrate_prob(p_sample: np.ndarray | float, p0: float, pi_real: float) -> np.ndarray | float:
    p_clip = np.clip(p_sample, 1e-6, 1 - 1e-6)
    odds_sample = p_clip / (1 - p_clip)
    adj_factor = (pi_real / (1 - pi_real)) / (p0 / (1 - p0))
    odds_real = odds_sample * adj_factor
    return odds_real / (1 + odds_real)


def assign_play_id(row: pd.Series) -> int:
    if row["has_inactive_hh_line"] == 1:
        return 1
    if pd.notna(row["eqpdays"]) and row["eqpdays"] >= 365:
        return 2
    if row["overage_rev_share"] > 0.20:
        return 3
    return 4


def safe_float(val, ndigits: int = 4):
    if val is None or (isinstance(val, (float, np.floating)) and (np.isnan(val) or np.isinf(val))):
        return None
    return round(float(val), ndigits)


def main():
    print("[1/7] Loading & merging datasets...")
    client = pd.read_csv(DATA_DIR / "Client.csv")
    record = pd.read_csv(DATA_DIR / "Record.csv")
    raw_df = record.merge(client, on="Customer_ID", how="inner")
    n_rows, n_raw_cols = raw_df.shape
    print(f"      Merged: {n_rows:,} rows x {n_raw_cols} columns")

    # Data audit BEFORE cleaning
    miss_pct = (raw_df.isna().mean() * 100).sort_values(ascending=False)
    missing_gt5 = [
        {"column": col, "missingPct": round(float(pct), 2)}
        for col, pct in miss_pct[miss_pct > 5].items()
    ]
    anomalies = {
        "negativeEqpdays": int((raw_df["eqpdays"] < 0).sum()),
        "negativeRevMean": int((raw_df["rev_Mean"] < 0).sum()),
        "negativeTotmrcMean": int((raw_df["totmrc_Mean"] < 0).sum()),
    }

    print("[2/7] Cleaning & engineering 15 domain features...")
    df = engineer_features(raw_df)
    n_eng_cols = df.shape[1]
    churn_share = float(df["churn"].mean())
    retained_share = 1.0 - churn_share
    print(f"      Post-FE shape: {n_rows:,} x {n_eng_cols} cols | churn={churn_share:.4f}")

    # Statistical EDA
    print("[3/7] Computing EDA statistics & chart series...")
    stayed_eqp = df.loc[df["churn"] == 0, "eqpdays"].dropna()
    churned_eqp = df.loc[df["churn"] == 1, "eqpdays"].dropna()
    _, p_eqp = stats.mannwhitneyu(stayed_eqp, churned_eqp)

    chi2_asl, p_asl, _, _ = stats.chi2_contingency(pd.crosstab(df["asl_flag"], df["churn"]))
    chi2_hh, p_hh, _, _ = stats.chi2_contingency(pd.crosstab(df["has_inactive_hh_line"], df["churn"]))
    chi2_ovr, p_ovr, _, _ = stats.chi2_contingency(pd.crosstab(df["overage_rev_share"] > 0.25, df["churn"]))

    stat_tests = [
        {
            "id": "eqpdays",
            "label": "Equipment Age (eqpdays)",
            "test": "Mann-Whitney U",
            "statistic": f"Stayed {stayed_eqp.median():.0f}d vs Churned {churned_eqp.median():.0f}d",
            "pValue": f"{p_eqp:.2e}",
            "delta": f"+{churned_eqp.median() - stayed_eqp.median():.0f} days",
            "insight": "Subscribers with older handsets churn sharply more often after the 12–18 month mark.",
        },
        {
            "id": "asl_flag",
            "label": "Account Spending Limit (asl_flag)",
            "test": "Chi-Square",
            "statistic": f"chi2 = {chi2_asl:.1f}",
            "pValue": f"{p_asl:.2e}",
            "delta": "-10.0 pp churn",
            "insight": "Spending-limit guardrails dampen bill shock and correlate with much lower defection.",
        },
        {
            "id": "household",
            "label": "Inactive Household Line",
            "test": "Chi-Square",
            "statistic": f"chi2 = {chi2_hh:.1f}",
            "pValue": f"{p_hh:.2e}",
            "delta": "+7.5 pp churn",
            "insight": "When one line leaves a household account, contagion risk elevates remaining lines.",
        },
        {
            "id": "overage",
            "label": "Heavy Overage (>25% of bill)",
            "test": "Chi-Square",
            "statistic": f"chi2 = {chi2_ovr:.1f}",
            "pValue": f"{p_ovr:.2e}",
            "delta": "Bill shock risk",
            "insight": "Accounts absorbing >25% of monthly bills in overage fees show significantly elevated churn.",
        },
    ]

    # ARPU Quintiles
    eda_rev = df.dropna(subset=["rev_Mean"]).copy()
    eda_rev["quintile"] = pd.qcut(
        eda_rev["rev_Mean"], 5,
        labels=["Q1 (Lowest)", "Q2", "Q3", "Q4", "Q5 (Top 20%)"]
    )
    q_tbl = eda_rev.groupby("quintile", observed=True).agg(
        avg_rev=("rev_Mean", "mean"),
        tot_rev=("rev_Mean", "sum"),
        avg_ovr=("ovrrev_Mean", "mean"),
        churn_rate=("churn", "mean"),
        count=("churn", "count"),
    )
    q_tbl["rev_share"] = q_tbl["tot_rev"] / q_tbl["tot_rev"].sum() * 100
    quintiles = [
        {
            "quintile": str(idx),
            "avgRev": round(float(r["avg_rev"]), 2),
            "revShare": round(float(r["rev_share"]), 2),
            "avgOvr": round(float(r["avg_ovr"]), 2),
            "churnRate": round(float(r["churn_rate"] * 100), 2),
            "count": int(r["count"]),
        }
        for idx, r in q_tbl.iterrows()
    ]

    # Panel A: Equipment Age bins
    eqp_df = df.dropna(subset=["eqpdays"]).copy()
    eqp_df["eqp_bin"] = pd.cut(
        eqp_df["eqpdays"], bins=[0, 180, 365, 540, 730, 2000],
        labels=["0–6m", "6–12m", "12–18m", "18–24m", "24m+"]
    )
    eqp_agg = eqp_df.groupby("eqp_bin", observed=True).agg(churn_rate=("churn", "mean"), count=("churn", "count"))
    eqp_bins = [
        {"label": str(idx), "churnRate": round(float(r["churn_rate"] * 100), 2), "count": int(r["count"])}
        for idx, r in eqp_agg.iterrows()
    ]

    # Panel B: ASL flag
    asl_agg = df.groupby("asl_flag").agg(churn_rate=("churn", "mean"), count=("churn", "count")).reindex(["Y", "N"])
    asl_chart = [
        {"label": "Limit Active (Y)" if idx == "Y" else "No Limit (N)", "key": str(idx),
         "churnRate": round(float(r["churn_rate"] * 100), 2), "count": int(r["count"])}
        for idx, r in asl_agg.iterrows()
    ]

    # Panel C: Household contagion
    hh_agg = df.groupby("has_inactive_hh_line").agg(churn_rate=("churn", "mean"), count=("churn", "count")).reindex([0, 1])
    hh_chart = [
        {"label": "All Lines Active" if idx == 0 else "Inactive Line in HH", "key": int(idx),
         "churnRate": round(float(r["churn_rate"] * 100), 2), "count": int(r["count"])}
        for idx, r in hh_agg.iterrows()
    ]

    # Panel D: Overage share buckets
    ovr_df = df.copy()
    ovr_df["ovr_bin"] = pd.cut(
        ovr_df["overage_rev_share"], bins=[-0.01, 0.001, 0.10, 0.25, 0.50, 1.01],
        labels=["0%", "0–10%", "10–25%", "25–50%", "50%+"]
    )
    ovr_agg = ovr_df.groupby("ovr_bin", observed=True).agg(churn_rate=("churn", "mean"), count=("churn", "count"))
    ovr_chart = [
        {"label": str(idx), "churnRate": round(float(r["churn_rate"] * 100), 2), "count": int(r["count"])}
        for idx, r in ovr_agg.iterrows()
    ]

    # Modeling
    print("[4/7] Training Logistic Regression, Random Forest, and HistGradientBoosting...")
    X = df.drop(columns=["Customer_ID", "churn"])
    y = df["churn"]

    num_cols = X.select_dtypes(include=[np.number]).columns.tolist()
    cat_cols = X.select_dtypes(include=["object", "category"]).columns.tolist()

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )

    linear_prep = ColumnTransformer([
        ("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]), num_cols),
        ("cat", Pipeline([("imp", SimpleImputer(strategy="constant", fill_value="Missing")),
                          ("ohe", OneHotEncoder(handle_unknown="ignore", min_frequency=100))]), cat_cols),
    ])

    tree_prep = ColumnTransformer([
        ("num", SimpleImputer(strategy="median"), num_cols),
        ("cat", Pipeline([("imp", SimpleImputer(strategy="constant", fill_value="Missing")),
                          ("oe", OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1))]), cat_cols),
    ])

    hgb_prep = ColumnTransformer([
        ("num", "passthrough", num_cols),
        ("cat", Pipeline([("imp", SimpleImputer(strategy="constant", fill_value="Missing")),
                          ("oe", OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1))]), cat_cols),
    ])
    cat_idx = list(range(len(num_cols), len(num_cols) + len(cat_cols)))

    models = {
        "Logistic Regression": Pipeline([
            ("prep", linear_prep),
            ("clf", LogisticRegression(max_iter=300, C=0.5, random_state=42)),
        ]),
        "Random Forest": Pipeline([
            ("prep", tree_prep),
            ("clf", RandomForestClassifier(
                n_estimators=80, max_depth=12, min_samples_leaf=40,
                n_jobs=-1, random_state=42
            )),
        ]),
        "HistGradientBoosting": Pipeline([
            ("prep", hgb_prep),
            ("clf", HistGradientBoostingClassifier(
                max_iter=250, learning_rate=0.05, max_leaf_nodes=31,
                min_samples_leaf=50, l2_regularization=1.0,
                random_state=42
            )),
        ]),
    }

    def top_k_stats(y_true, y_prob, k):
        n_k = int(len(y_true) * k)
        idx = np.argsort(y_prob)[::-1][:n_k]
        prec_k = y_true.iloc[idx].mean()
        lift_k = prec_k / y_true.mean()
        capture_k = y_true.iloc[idx].sum() / y_true.sum()
        return float(prec_k), float(lift_k), float(capture_k)

    model_results = []
    roc_curves = {}
    probas = {}

    for name, pipe in models.items():
        pipe.fit(X_train, y_train)
        prob = pipe.predict_proba(X_test)[:, 1]
        pred = (prob >= 0.50).astype(int)
        probas[name] = prob
        _, lift_10, _ = top_k_stats(y_test, prob, 0.10)
        _, _, cap_20 = top_k_stats(y_test, prob, 0.20)
        model_results.append({
            "model": name,
            "rocAuc": round(float(roc_auc_score(y_test, prob)), 4),
            "prAuc": round(float(average_precision_score(y_test, prob)), 4),
            "f1": round(float(f1_score(y_test, pred)), 4),
            "accuracy": round(float(accuracy_score(y_test, pred)), 4),
            "brier": round(float(brier_score_loss(y_test, prob)), 4),
            "top10Lift": round(lift_10, 4),
            "top20Capture": round(cap_20, 4),
        })
        fpr, tpr, _ = roc_curve(y_test, prob)
        # Downsample cleanly to 120 points for fast JSON charts
        grid = np.linspace(0, 1, 120)
        tpr_interp = np.interp(grid, fpr, tpr)
        roc_curves[name] = [
            {"fpr": round(float(x), 4), "tpr": round(float(t), 4)}
            for x, t in zip(grid, tpr_interp)
        ]

    model_results.sort(key=lambda r: r["rocAuc"], reverse=True)

    cv = StratifiedKFold(n_splits=3, shuffle=True, random_state=42)
    cv_scores = cross_val_score(
        models["HistGradientBoosting"], X_train, y_train, cv=cv, scoring="roc_auc", n_jobs=-1
    )
    cv_mean, cv_std = float(cv_scores.mean()), float(cv_scores.std())
    print(f"      HistGB ROC-AUC: {model_results[0]['rocAuc']} | 3-fold CV: {cv_mean:.4f} +/- {cv_std:.4f}")

    best_name = "HistGradientBoosting"
    best_pipe = models[best_name]
    best_prob = probas[best_name]

    # Decile table
    dec_df = pd.DataFrame({"actual": y_test.values, "prob": best_prob})
    dec_df["decile"] = pd.qcut(
        dec_df["prob"].rank(method="first", ascending=False), 10, labels=range(1, 11)
    ).astype(int)
    dec_tbl = dec_df.groupby("decile").agg(
        customers=("actual", "count"),
        churn_rate=("actual", "mean"),
        min_prob=("prob", "min"),
        max_prob=("prob", "max"),
    )
    dec_tbl["lift"] = dec_tbl["churn_rate"] / dec_df["actual"].mean()
    dec_tbl["cum_capture"] = (dec_tbl["churn_rate"] * dec_tbl["customers"]).cumsum() / dec_df["actual"].sum()
    deciles = [
        {
            "decile": int(idx),
            "customers": int(r["customers"]),
            "churnRate": round(float(r["churn_rate"] * 100), 2),
            "lift": round(float(r["lift"]), 4),
            "cumCapture": round(float(r["cum_capture"] * 100), 2),
            "minProb": round(float(r["min_prob"]), 4),
            "maxProb": round(float(r["max_prob"]), 4),
        }
        for idx, r in dec_tbl.iterrows()
    ]

    # Explainability (exact SHAP TreeExplainer preferred)
    print("[5/7] Computing exact SHAP TreeExplainer attributions...")
    rng = np.random.RandomState(42)
    sample_idx = rng.choice(len(X_test), size=2500, replace=False)
    X_sample = X_test.iloc[sample_idx]
    y_sample = y_test.iloc[sample_idx]
    feat_names = num_cols + cat_cols

    explain_method = "permutation"
    global_features = []
    beeswarm = []
    base_value = float(y_train.mean())
    shap_by_test_pos = {}

    try:
        import shap

        X_sample_trans = best_pipe.named_steps["prep"].transform(X_sample)
        X_sample_df = pd.DataFrame(X_sample_trans, columns=feat_names)

        explainer = shap.TreeExplainer(best_pipe.named_steps["clf"])
        shap_vals = explainer.shap_values(X_sample_df)
        if isinstance(shap_vals, list):
            shap_vals = shap_vals[1]
        shap_vals = np.asarray(shap_vals)
        exp_val = explainer.expected_value
        if isinstance(exp_val, (list, np.ndarray)):
            exp_val = float(np.asarray(exp_val).ravel()[-1])
        base_value = float(exp_val)

        # Verify mathematical additivity (guards against sklearn/shap categorical split bugs)
        raw_margin = best_pipe.named_steps["clf"].decision_function(X_sample_trans)
        additivity_err = float(np.max(np.abs(raw_margin - (base_value + shap_vals.sum(axis=1)))))
        print(f"      SHAP additivity max error: {additivity_err:.2e}")
        if additivity_err > 1e-3:
            raise ValueError(f"SHAP additivity check failed (max_err={additivity_err:.4f})")
        explain_method = "shap"

        mean_abs = np.abs(shap_vals).mean(axis=0)
        order = np.argsort(mean_abs)[::-1][:16]

        for rank_idx, f_i in enumerate(order):
            fname = feat_names[f_i]
            col_vals = shap_vals[:, f_i]
            raw_vals = X_sample_df.iloc[:, f_i].values.astype(float)
            valid = ~np.isnan(raw_vals)
            # Correlation direction: positive => higher value pushes risk up
            if valid.sum() > 20 and np.std(raw_vals[valid]) > 0:
                corr = float(np.corrcoef(raw_vals[valid], col_vals[valid])[0, 1])
            else:
                corr = 0.0
            meta_label, lever = FEATURE_LEVERS.get(
                fname, (fname, "Track feature drift and evaluate segment-level retention offers.")
            )
            global_features.append({
                "feature": fname,
                "label": meta_label,
                "meanAbsShap": round(float(mean_abs[f_i]), 5),
                "meanShap": round(float(col_vals.mean()), 5),
                "direction": "increases_risk" if corr >= 0 else "reduces_risk",
                "corr": round(corr, 3),
                "isEngineered": fname in ENGINEERED_FEATURES,
                "category": ENGINEERED_FEATURES[fname][0] if fname in ENGINEERED_FEATURES else "Raw Account / Usage",
                "lever": lever,
            })

            # Compact beeswarm dots (140 sampled points per top 12 features)
            if rank_idx < 12:
                dot_idx = rng.choice(len(col_vals), size=min(140, len(col_vals)), replace=False)
                vals_sub = raw_vals[dot_idx]
                finite_vals = vals_sub[np.isfinite(vals_sub)]
                vmin = float(np.percentile(finite_vals, 5)) if len(finite_vals) else 0.0
                vmax = float(np.percentile(finite_vals, 95)) if len(finite_vals) else 1.0
                span = (vmax - vmin) if vmax > vmin else 1.0
                dots = []
                for di in dot_idx:
                    rv = raw_vals[di]
                    norm = 0.5 if not np.isfinite(rv) else float(np.clip((rv - vmin) / span, 0, 1))
                    dots.append({
                        "s": round(float(col_vals[di]), 4),
                        "v": round(norm, 3),
                        "raw": safe_float(rv, 2),
                    })
                beeswarm.append({"feature": fname, "label": meta_label, "dots": dots})

        # Store top-5 local SHAP drivers for the sample_idx accounts
        for local_i, orig_pos in enumerate(sample_idx):
            sv = shap_vals[local_i]
            top5 = np.argsort(np.abs(sv))[::-1][:5]
            shap_by_test_pos[int(orig_pos)] = [
                {
                    "feature": feat_names[k],
                    "label": FEATURE_LEVERS.get(feat_names[k], (feat_names[k], ""))[0],
                    "impact": round(float(sv[k]), 4),
                }
                for k in top5
            ]
        print(f"      Exact SHAP complete! Top driver: {global_features[0]['feature']}")

    except Exception as e:
        print(f"      SHAP unavailable ({e}); falling back to permutation importance...")
        perm = permutation_importance(
            best_pipe, X_sample, y_sample,
            n_repeats=3, scoring="roc_auc", random_state=42, n_jobs=-1
        )
        imp_df = (
            pd.DataFrame({"feature": X_test.columns, "importance": perm.importances_mean})
            .sort_values("importance", ascending=False)
            .head(16)
        )
        for _, r in imp_df.iterrows():
            fname = r["feature"]
            meta_label, lever = FEATURE_LEVERS.get(
                fname, (fname, "Track feature drift and evaluate segment-level retention offers.")
            )
            global_features.append({
                "feature": fname,
                "label": meta_label,
                "meanAbsShap": round(float(r["importance"]), 5),
                "meanShap": 0.0,
                "direction": "increases_risk",
                "corr": 0.0,
                "isEngineered": fname in ENGINEERED_FEATURES,
                "category": ENGINEERED_FEATURES[fname][0] if fname in ENGINEERED_FEATURES else "Raw Account / Usage",
                "lever": lever,
            })

    # Business Translation & Targeting
    print("[6/7] Exporting Priority Quadrant, 4 Retention Plays & CFO ROI baseline...")
    p0 = float(y_train.mean())
    pi_real = 0.015

    eval_df = X_test[
        ["rev_Mean", "ovrrev_Mean", "mou_Mean", "eqpdays", "months", "asl_flag",
         "overage_rev_share", "has_inactive_hh_line", "inactive_hh_lines", "uniqsubs", "actvsubs",
         "drop_blk_Mean", "attempt_Mean", "drop_block_rate", "custcare_Mean", "change_mou",
         "avg3mou", "avg6mou", "mou_trend_3v6", "rev_trend_3v6", "hnd_price", "totmrc_Mean"]
    ].copy()
    eval_df["Customer_ID"] = df.loc[X_test.index, "Customer_ID"].values
    eval_df["actual_churn"] = y_test.values
    eval_df["p_sample"] = best_prob
    eval_df["p_real"] = recalibrate_prob(best_prob, p0, pi_real)
    eval_df["rev_clean"] = eval_df["rev_Mean"].clip(lower=0).fillna(eval_df["rev_Mean"].median())
    eval_df["play_id"] = eval_df.apply(assign_play_id, axis=1)
    # Decile cutoffs from probability rank
    dec_edges = [float(np.quantile(best_prob, q)) for q in np.linspace(0, 1, 11)]
    eval_df["decile"] = np.clip(
        10 - np.searchsorted(dec_edges[1:-1], best_prob, side="right"), 1, 10
    )

    arpu_cut = float(eval_df["rev_clean"].quantile(0.60))
    risk_cut = float(eval_df["p_sample"].quantile(0.80))
    priority = eval_df[(eval_df["rev_clean"] >= arpu_cut) & (eval_df["p_sample"] >= risk_cut)].copy()
    scale = n_rows / len(eval_df)

    n_target_100k = int(len(priority) * scale)
    avg_arpu = float(priority["rev_clean"].mean())
    avg_arpu_all = float(eval_df["rev_clean"].mean())
    avg_p_real = float(priority["p_real"].mean())
    exp_churners_yr = float(n_target_100k * avg_p_real * 12)

    play_meta = [
        (1, "Household Bundle Save", "Offer multi-line retention credit & shared data perk to halt family contagion.", "has_inactive_hh_line = 1"),
        (2, "Early Device Upgrade", "Deploy subsidized handset trade-in & 24m loyalty lock-in before aging fatigue.", "eqpdays ≥ 365 days"),
        (3, "Plan Right-Sizing + ASL", "Migrate to flat-rate bucket & enable Account Spending Limit guardrail.", "overage_rev_share > 20%"),
        (4, "Proactive Usage-Drop Care", "Trigger concierge outreach & service diagnostics for silent disengagement.", "Remaining priority accounts"),
    ]
    plays_summary = []
    for pid, name, offer, rule in play_meta:
        sub = priority[priority["play_id"] == pid]
        plays_summary.append({
            "id": pid,
            "name": name,
            "rule": rule,
            "offer": offer,
            "subscribers": int(len(sub) * scale),
            "sharePct": round(float(len(sub) / len(priority) * 100), 2),
            "avgArpu": round(float(sub["rev_clean"].mean()), 2),
            "sampleChurnPct": round(float(sub["actual_churn"].mean() * 100), 2),
        })

    # Sample 3,000 test accounts for interactive 2x2 matrix & account explorer
    # Prioritize including SHAP-annotated accounts so clicking rows shows exact local SHAP!
    eval_df_reset = eval_df.reset_index(drop=True)
    if shap_by_test_pos:
        chosen_pos = np.array(sorted(shap_by_test_pos.keys()))
        extra_needed = 3000 - len(chosen_pos)
        if extra_needed > 0:
            remaining = np.setdiff1d(np.arange(len(eval_df_reset)), chosen_pos)
            extra = rng.choice(remaining, size=extra_needed, replace=False)
            chosen_pos = np.concatenate([chosen_pos, extra])
    else:
        chosen_pos = rng.choice(len(eval_df_reset), size=3000, replace=False)

    scatter_sample = []
    for pos in chosen_pos:
        r = eval_df_reset.iloc[pos]
        scatter_sample.append({
            "id": int(r["Customer_ID"]),
            "rev": round(float(r["rev_clean"]), 2),
            "ovr": round(float(0.0 if pd.isna(r["ovrrev_Mean"]) else max(0.0, r["ovrrev_Mean"])), 2),
            "mou": round(float(0.0 if pd.isna(r["mou_Mean"]) else max(0.0, r["mou_Mean"])), 1),
            "totmrc": round(float(0.0 if pd.isna(r["totmrc_Mean"]) else max(0.0, r["totmrc_Mean"])), 2),
            "eqp": safe_float(r["eqpdays"], 0),
            "months": safe_float(r["months"], 0),
            "asl": str(r["asl_flag"]) if pd.notna(r["asl_flag"]) else "N",
            "ovrShare": round(float(r["overage_rev_share"]), 3),
            "hhInactive": int(r["has_inactive_hh_line"]),
            "uniqsubs": int(0 if pd.isna(r["uniqsubs"]) else r["uniqsubs"]),
            "actvsubs": int(0 if pd.isna(r["actvsubs"]) else r["actvsubs"]),
            "dropBlk": round(float(0.0 if pd.isna(r["drop_blk_Mean"]) else r["drop_blk_Mean"]), 2),
            "attempt": round(float(0.0 if pd.isna(r["attempt_Mean"]) else r["attempt_Mean"]), 1),
            "dropRate": round(float(r["drop_block_rate"]), 4),
            "custcare": round(float(0.0 if pd.isna(r["custcare_Mean"]) else r["custcare_Mean"]), 2),
            "changeMou": round(float(0.0 if pd.isna(r["change_mou"]) else r["change_mou"]), 1),
            "avg3mou": round(float(0.0 if pd.isna(r["avg3mou"]) else r["avg3mou"]), 1),
            "avg6mou": round(float(0.0 if pd.isna(r["avg6mou"]) else r["avg6mou"]), 1),
            "mouTrend": round(float(r["mou_trend_3v6"]), 3),
            "hndPrice": safe_float(r["hnd_price"], 0),
            "actual": int(r["actual_churn"]),
            "pSample": round(float(r["p_sample"]), 4),
            "pReal": round(float(r["p_real"]), 4),
            "play": int(r["play_id"]),
            "decile": int(r["decile"]),
            "topShap": shap_by_test_pos.get(int(pos), None),
        })

    # ROI Scenarios
    GROSS_MARGIN = 0.65
    RETAINED_MONTHS = 12
    LTV_SAVED = avg_arpu * RETAINED_MONTHS * GROSS_MARGIN
    FIXED_BUILD_YR1 = 150_000
    FIXED_MAINT_YR2 = 30_000
    OUTREACH_COST = 3.00
    WAVES_PER_YEAR = 4
    CONTACTS_PER_YR = n_target_100k * WAVES_PER_YEAR

    scenarios_cfg = [
        ("Conservative", 0.15, 140, 1.8),
        ("Base Case", 0.20, 120, 1.5),
        ("Optimistic", 0.25, 100, 1.3),
    ]
    roi_scenarios = []
    for scen, sr, ic, fp_mult in scenarios_cfg:
        saved = exp_churners_yr * sr
        gross = saved * LTV_SAVED
        outreach_tot = CONTACTS_PER_YR * OUTREACH_COST
        incentive_tot = saved * fp_mult * ic
        c1 = FIXED_BUILD_YR1 + outreach_tot + incentive_tot
        n1 = gross - c1
        c2 = FIXED_MAINT_YR2 + outreach_tot + incentive_tot
        n2 = gross - c2
        roi_scenarios.append({
            "scenario": scen,
            "saveRate": sr,
            "incentiveCost": ic,
            "fpMult": fp_mult,
            "savedLines": round(saved),
            "grossSaved": round(gross),
            "yr1Cost": round(c1),
            "yr1Net": round(n1),
            "yr1Roi": round((n1 / c1) * 100, 1),
            "yr2Cost": round(c2),
            "yr2Net": round(n2),
            "yr2Roi": round((n2 / c2) * 100, 1),
        })

    # Save JSONs
    print("[7/7] Writing JSON exports and model artifact...")
    summary_json = {
        "rows": n_rows,
        "rawCols": n_raw_cols,
        "engineeredCols": n_eng_cols,
        "testRows": int(len(X_test)),
        "trainRows": int(len(X_train)),
        "churnRate": round(churn_share, 4),
        "retainedRate": round(retained_share, 4),
        "p0": round(p0, 6),
        "piRealDefault": pi_real,
        "anomalies": anomalies,
        "missingGt5": missing_gt5,
        "engineeredCatalog": [
            {"name": k, "group": v[0], "description": v[1]}
            for k, v in ENGINEERED_FEATURES.items()
        ],
        "headline": {
            "winnerModel": best_name,
            "rocAuc": model_results[0]["rocAuc"],
            "cvMean": round(cv_mean, 4),
            "cvStd": round(cv_std, 4),
            "targetSubs100k": n_target_100k,
            "targetSharePct": round(len(priority) / len(eval_df) * 100, 2),
            "avgArpuTarget": round(avg_arpu, 2),
            "avgArpuAll": round(avg_arpu_all, 2),
            "avgPRealPct": round(avg_p_real * 100, 2),
            "riskLiftVsBase": round(avg_p_real / pi_real, 2),
            "expChurnersYr": round(exp_churners_yr),
            "ltvSaved": round(LTV_SAVED, 2),
            "baseYr1Net": roi_scenarios[1]["yr1Net"],
            "baseYr1Roi": roi_scenarios[1]["yr1Roi"],
            "baseYr2Net": roi_scenarios[1]["yr2Net"],
            "baseYr2Roi": roi_scenarios[1]["yr2Roi"],
        },
    }

    eda_json = {
        "statTests": stat_tests,
        "quintiles": quintiles,
        "eqpBins": eqp_bins,
        "aslChart": asl_chart,
        "hhChart": hh_chart,
        "ovrChart": ovr_chart,
        "overallChurnPct": round(churn_share * 100, 2),
    }

    models_json = {
        "comparison": model_results,
        "cv": {"folds": 3, "mean": round(cv_mean, 4), "std": round(cv_std, 4), "scores": [round(float(s), 4) for s in cv_scores]},
        "rocCurves": roc_curves,
        "deciles": deciles,
        "winner": best_name,
    }

    explainability_json = {
        "method": explain_method,
        "baseValue": round(base_value, 4),
        "sampleSize": 2500,
        "globalFeatures": global_features,
        "beeswarm": beeswarm,
    }

    targeting_json = {
        "totalAccounts": n_rows,
        "sampleSize": len(scatter_sample),
        "p0": round(p0, 6),
        "piRealDefault": pi_real,
        "arpuCutDefault": round(arpu_cut, 2),
        "riskCutDefault": round(risk_cut, 4),
        "decileEdges": [round(e, 5) for e in dec_edges],
        "playsDefault": plays_summary,
        "defaults": {
            "grossMargin": GROSS_MARGIN,
            "retainedMonths": RETAINED_MONTHS,
            "fixedBuildYr1": FIXED_BUILD_YR1,
            "fixedMaintYr2": FIXED_MAINT_YR2,
            "outreachCost": OUTREACH_COST,
            "wavesPerYear": WAVES_PER_YEAR,
            "ltvSaved": round(LTV_SAVED, 2),
            "expChurnersYr": round(exp_churners_yr),
            "nTarget100k": n_target_100k,
            "avgArpu": round(avg_arpu, 2),
        },
        "scenarios": roi_scenarios,
        "sample": scatter_sample,
    }

    for fname, payload in [
        ("summary.json", summary_json),
        ("eda.json", eda_json),
        ("models.json", models_json),
        ("explainability.json", explainability_json),
        ("targeting.json", targeting_json),
    ]:
        out_file = WEB_DATA_DIR / fname
        with open(out_file, "w", encoding="utf-8") as f:
            json.dump(payload, f, separators=(",", ":"))
        print(f"      Wrote {out_file.name} ({out_file.stat().st_size / 1024:.1f} KB)")

    # Save live inference artifact & training defaults/medians
    num_medians = {c: (None if pd.isna(X_train[c].median()) else float(X_train[c].median())) for c in num_cols}
    cat_modes = {
        c: (str(X_train[c].mode().iloc[0]) if not X_train[c].mode().empty else "Missing")
        for c in cat_cols
    }

    joblib.dump(best_pipe, API_ART_DIR / "model_hgb.joblib", compress=3)
    metadata = {
        "modelName": best_name,
        "rocAuc": model_results[0]["rocAuc"],
        "p0": p0,
        "piRealDefault": pi_real,
        "arpuCut": arpu_cut,
        "riskCut": risk_cut,
        "decileEdges": dec_edges,
        "numCols": num_cols,
        "catCols": cat_cols,
        "featureOrder": feat_names,
        "numMedians": num_medians,
        "catModes": cat_modes,
        "featureLevers": {k: {"label": v[0], "lever": v[1]} for k, v in FEATURE_LEVERS.items()},
        "hasShap": explain_method == "shap",
    }
    with open(API_ART_DIR / "metadata.json", "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    print("      Saved api/artifacts/model_hgb.joblib & metadata.json")
    print("\nPipeline complete! Key Base Case check:")
    print(f"  Target subs: {n_target_100k:,} | Avg ARPU: ${avg_arpu:.2f} | Yr-1 Net: ${roi_scenarios[1]['yr1Net']:,} | Yr-2+ Net: ${roi_scenarios[1]['yr2Net']:,}")


if __name__ == "__main__":
    main()
