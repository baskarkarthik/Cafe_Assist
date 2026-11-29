# Architecture & Engineering Decisions

## 1. Web App with Gemini Features vs. ADK Agentic App
- **Choice:** Web App with Gemini Features (FastAPI + Gemini Flash structured JSON output).
- **Trade-off:** An ADK agent loop adds latency, token cost, and non-determinism. Food-safety eligibility (`use_by_deadline` checks, storage rules) and inventory locking (`SELECT ... FOR UPDATE`) must be deterministic, so Gemini is strictly scoped to pricing/combo recommendations over pre-validated surplus items, followed by mandatory human approval.

## 2. Single Cloud Run Container (FastAPI + Built React SPA)
- **Choice:** Serve the compiled Vite/React production bundle from FastAPI in production, while keeping separate dev servers locally.
- **Trade-off:** Slightly larger container image, but eliminates cross-origin latency, halves Cloud Run cold starts, and simplifies single-URL sharing for hackathon judges.

## 3. Cloud SQL PostgreSQL (`db-f1-micro`) with Power-Control Scripts
- **Choice:** Cloud SQL PostgreSQL 16 in `asia-south1` (`db-f1-micro`, 10 GB HDD, zonal) paired with `infra/db_power.sh` start/stop controls.
- **Trade-off:** Unlike Firestore ($0 idle), Cloud SQL charges hourly (~$0.015/hr) when active. Stopping the instance outside demo hours keeps monthly spend around ~$2.35/mo (under the $5.00 budget cap) while preserving true SQL row-level locking (`SELECT ... FOR UPDATE`) to prevent overselling.

## 4. Firebase Authentication for Café Admin Routes
- **Choice:** Firebase Authentication ID tokens verified server-side by `firebase-admin` in FastAPI.
- **Trade-off:** Requires enabling Firebase Auth in the `popup-991a91` console, but avoids storing custom password reset flows and gives both Email/Password and Google Sign-In securely.

## 5. INR (`₹`) Display & Counter-Pickup Flow
- **Choice:** Store monetary values in integer **paise** (`price_paise`) in PostgreSQL and format as `₹` in React; orders reserve inventory for counter pickup without storing payment cards.
- **Trade-off:** Avoids floating-point rounding drift and PCI compliance scope.

## 6. Cloud Build Gate Before Deployment & Explicit Teardown
- **Choice:** Gate `cloudbuild.yaml` Cloud Run deploys on passing `tsc`, `format.test.ts`, `pytest`, and offline `eval_gemini.py`, and use `CLOUD_LOGGING_ONLY` + `infra/teardown.sh`.
- **Trade-off:** Adds ~90 seconds to CI runs, but prevents broken builds or safety-regression code from reaching production and guarantees clean project teardown after judging.
