# Zero-Waste Deal AI

AI-powered surplus food marketplace and discount engine that helps cafés reduce food waste while ensuring deterministic food-safety deadlines and zero overselling.

## Architecture Overview

- **Frontend:** React + TypeScript + Tailwind CSS (INR `₹` currency formatting)
- **Backend:** Python FastAPI (deterministic food-safety filter, transactional `SELECT ... FOR UPDATE` inventory locking, static SPA serving in production)
- **AI:** Google Gemini Flash API (`GEMINI_API_KEY` stored in Secret Manager)
- **Database:** Google Cloud SQL (PostgreSQL 16, `db-f1-micro` in `asia-south1`)
- **Auth:** Firebase Authentication (ID tokens verified via Firebase Admin, with gated hackathon demo passcode for local testing)
- **Hosting:** Google Cloud Run (`min-instances=0`, single container)

```mermaid
flowchart LR
    U[Customer / Café Admin Browser] -->|HTTPS| CR[Cloud Run: FastAPI + React SPA]
    CR -->|Verify ID Token| AUTH[Firebase Auth]
    CR -->|Transactions + SELECT FOR UPDATE| DB[(Cloud SQL PostgreSQL 16)]
    CR -->|Read Secret| SM[Secret Manager]
    CR -->|Validated Surplus Items| GEM[Gemini Flash API]
```

## Phase 2 — Bootstrap Google Cloud Infrastructure

```bash
export PROJECT_ID="popup-991a91"
export REGION="asia-south1"
export GEMINI_API_KEY="your-gemini-api-key"
chmod +x infra/setup.sh infra/db_power.sh
./infra/setup.sh
```

### Budget Control ($5.00/mo Cap)

```bash
./infra/db_power.sh stop    # Pause compute charges ($0/hr compute, ~$0.90/mo storage)
./infra/db_power.sh start   # Resume before testing or hackathon judging
./infra/db_power.sh status  # Inspect state and connection name
```

## Phase 3 — Run Locally

### 1. Start the Python FastAPI Backend

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
export GEMINI_API_KEY="your-gemini-api-key"
uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```

*(When `SQL_HOST` and `SQL_PASSWORD` are unset, the backend uses `zerowaste_local.db` SQLite and automatically seeds Brew & Crumb Roastery demo data in INR `₹`.)*

### 2. Start the React + Vite Frontend

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Vite proxies `/api/*` requests directly to FastAPI on port `8000`.

### 3. Main User Flows Walkthrough

1. **Customer Portal (`Marketplace`)**: Browse live deals priced in `₹`, filter by Pastries/Sandwiches/Beverages/Combos, click **Reserve Deal**, enter name and mobile number, and receive a pickup code (`ZWxxx`).
2. **Café Admin (`Café Admin`)**: Sign in with demo passcode `cafe-demo-2026` (or a Firebase ID Token), inspect food-safety screening (notice the seeded expired Morning Egg Brioche Melt is automatically excluded), log a new surplus item, click **Generate AI Deal Proposals**, and **Approve & Publish** a Gemini-recommended deal.
3. **Analytics (`Analytics`)**: View recovered INR revenue, customer savings, items sold, and kg of food waste avoided.

## Phase 4 — Automated Tests & Gemini Eval Suite

```bash
# Frontend utility tests (Node 22+)
node --experimental-strip-types --test src/lib/format.test.ts

# Backend API, food-safety, auth, and concurrent anti-overselling tests
pytest -v backend/tests/test_safety_and_orders.py

# 16-case Gemini eval & prompt-injection suite (offline guardrail mode)
python3 -m backend.tests.eval_gemini

# 16-case Gemini eval against live Gemini Flash API
export GEMINI_API_KEY="your-gemini-api-key"
python3 -m backend.tests.eval_gemini --live
```

## Phase 5 — Deploy to Google Cloud Run (`asia-south1`)

```bash
chmod +x infra/deploy.sh infra/verify_live.sh
./infra/deploy.sh
```

The script builds the multi-stage Docker image via Cloud Build, pushes to `asia-south1-docker.pkg.dev/popup-991a91/zero-waste-repo`, mounts the Cloud SQL Unix socket, injects `GEMINI_API_KEY` and `SQL_PASSWORD` from Secret Manager, scales `min-instances=0`, and runs `./infra/verify_live.sh <PUBLIC_URL>`.

When finished judging/testing, pause Cloud SQL compute charges:

```bash
./infra/db_power.sh stop
```

## Phase 6 — Operate, CI/CD & Teardown

### 1. Observability & Alerts

```bash
chmod +x infra/monitoring.sh infra/teardown.sh
./infra/monitoring.sh
```

View live Cloud Run logs:

```bash
gcloud run services logs read zero-waste-deal-ai --region=asia-south1 --project=popup-991a91 --limit=50
```

### 2. CI/CD Pipeline (`cloudbuild.yaml`)

Connect your repository in Cloud Build (or run manually):

```bash
gcloud builds submit --config=cloudbuild.yaml --project=popup-991a91 .
```

The pipeline runs frontend typechecks + unit tests, backend `pytest` + 16-case Gemini evals, builds the Docker image, pushes to Artifact Registry, and deploys to Cloud Run.

### 3. Full Resource Teardown

```bash
CONFIRM_TEARDOWN=yes ./infra/teardown.sh
```
