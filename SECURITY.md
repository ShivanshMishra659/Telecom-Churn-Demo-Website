# Security Policy & Audit Summary

## Scope & Threat Model
This repository contains:
- **`web/`** — Static React + Vite + TypeScript analytics dashboard displaying precomputed, anonymized telecom metrics (`web/public/data/*.json`).
- **`api/app.py`** — Optional local Flask inference server running `HistGradientBoostingClassifier` + exact SHAP (`127.0.0.1:5001`).
- **`ml/train_and_export.py`** — Offline deterministic training & export pipeline.

## Controls Implemented
- **Zero Secrets & Zero PII:** Verified no API keys, credentials, or personal identifiers exist in code or exported JSONs (only anonymized integer IDs `1000032`–`1099883`).
- **Explicit CORS Allowlist:** `api/app.py` restricts cross-origin requests via `ALLOWED_ORIGINS` (defaults strictly to `http://localhost:5173` and `http://127.0.0.1:5173`).
- **Upload & Input Hardening:**
  - 2 MB maximum upload limit (`MAX_CONTENT_LENGTH`) and 500-row cap on `/api/score-batch`
  - Strict `.csv` extension check, safe parse error handling, and finite-number bounds checks (`parse_finite_float`)
  - No raw stack traces exposed on `500` errors
- **CSV Formula Injection Mitigation (CWE-1236):** Prefix escaping for `=`, `+`, `-`, `@`, `\t`, `\r` in both backend batch responses and frontend CSV exports.
- **Security Headers & CSP:**
  - Production frontend builds inject a strict `Content-Security-Policy` (`script-src 'self'`, `base-uri 'self'`, `form-action 'self'`) and `referrer` policy.
  - Flask API sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Cache-Control: no-store`.
- **Dependency Hygiene:** `pnpm audit --audit-level=moderate` passed with **0 known vulnerabilities**.
- **Dataset Hygiene:** Raw `data/*.csv` files (~46 MB) are excluded via `.gitignore`.
- **Model Artifact Trust Boundary:** Only load `api/artifacts/model_hgb.joblib` generated locally by `ml/train_and_export.py` or from a trusted release — never deserialize untrusted `.joblib` files.
- **Production Serving Note:** Flask's built-in server is for local demos only. For public API hosting, place behind a WSGI server (e.g. `gunicorn` / `waitress`) and HTTPS reverse proxy.

## Reporting a Vulnerability
Please open a **GitHub Security Advisory** (preferred) or a private issue on the repository rather than posting exploit details publicly.
