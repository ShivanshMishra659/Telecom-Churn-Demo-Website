# Telecom Churn Prediction & Retention Targeting — Demo Website
#### Live link [https://churnlytics-web.onrender.com/]

Interactive analytics web application for the **GCI World 2026** final assignment: churn prediction, exact machine-precision SHAP explainability, Saerens (2002) prior-odds recalibration, 4 mutually exclusive retention playbooks, and scenario-based CFO ROI modeling on **100,000 telecom accounts**.

Styled in a **Warm Watercolor Parchment & Botanical Sketchbook** theme with full **Evening Ink** dark mode support.

## Project Structure

```text
Telcom-Churn-Demo/
├── .github/workflows/deploy.yml   # GitHub Pages auto-build & deploy
├── .gitignore                     # Excludes raw CSVs, node_modules, dist, .env
├── LICENSE                        # MIT License
├── SECURITY.md                    # Security controls & disclosure policy
├── data/                          # Place local Client.csv & Record.csv here (gitignored)
├── ml/
│   ├── requirements.txt
│   └── train_and_export.py        # Deterministic ML pipeline + verified SHAP exports
├── api/
│   ├── artifacts/                 # Saved model_hgb.joblib & metadata.json
│   └── app.py                     # Optional hardened Flask inference API
└── web/
    ├── public/data/               # Precomputed real JSON outputs (zero PII)
    └── src/                       # React + Vite + TypeScript + Tailwind + Recharts
```

## Publish to GitHub Pages (Static Demo — Zero Backend Needed)

The frontend is pre-configured with relative asset paths (`base: './'`), `.nojekyll`, production CSP headers, and clean static-mode behavior (no `/api/health` 404 console errors when deployed without a backend).

```powershell
git remote add origin https://github.com/<your-username>/<your-repo-name>.git
git push -u origin main
```

Then on GitHub:
1. Open **Settings → Pages**
2. Under **Build and deployment → Source**, choose **GitHub Actions**
3. GitHub automatically runs `.github/workflows/deploy.yml` and publishes your live site!

## Run Locally

### Frontend Only (Static Artifacts)
```powershell
cd web
pnpm install
pnpm dev
# http://localhost:5173
```

### Full Stack (Frontend + Live Flask `HistGradientBoosting` + SHAP API)
```powershell
# Terminal 1 — API (binds strictly to 127.0.0.1:5001)
pip install -r ml/requirements.txt
python api/app.py

# Terminal 2 — Web UI
cd web
pnpm install
pnpm dev
```

To connect a deployed frontend to a separately hosted API, set `VITE_API_URL=https://your-api.example.com` at build time and configure `ALLOWED_ORIGINS` on the Flask server.

### Retrain ML Artifacts (Optional)
Download `Client.csv` and `Record.csv` into `data/`, then run:
```powershell
python ml/train_and_export.py
```

## Six Interactive Views
1. **Journal (Overview)** — Executive spread, 5 headline KPIs, methodology flow, and 4 retention playbooks
2. **Audit & Drivers (EDA)** — Missingness, anomalies, ARPU quintile revenue concentration, statistical tests (`p < 1e-28`), and 15 engineered features
3. **Models & Lift** — `HistGradientBoosting` (`ROC-AUC 0.6929`, CV `0.6928 ± 0.0021`) vs `Random Forest` vs `Logistic Regression`, ROC curves, and decile lift slider
4. **SHAP Levers** — Exact additive SHAP `TreeExplainer` (`max error 4.00e-15`), beeswarm plot, and operational lever translation
5. **Matrix & ROI** — Interactive 2×2 Risk-Value scatter matrix, Saerens base-churn slider, live 4-play breakdown, CFO unit economics lab, and CSV export
6. **Live Simulator** — Real-time What-If scorer, held-out 3,000-account explorer with local SHAP waterfalls, and CSV batch scoring (≤500 rows, ≤2 MB)
