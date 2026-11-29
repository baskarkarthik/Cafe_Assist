#!/usr/bin/env bash
set -euo pipefail

# Zero-Waste Deal AI — Cloud Run Deployment Script (Phase 5)
# Target Project: popup-991a91 | Region: asia-south1

PROJECT_ID="${PROJECT_ID:-popup-991a91}"
REGION="${REGION:-asia-south1}"
SERVICE_NAME="${SERVICE_NAME:-zero-waste-deal-ai}"
AR_REPO="${AR_REPO:-zero-waste-repo}"
SQL_INSTANCE="${SQL_INSTANCE:-zero-waste-pg}"
DB_NAME="${DB_NAME:-zerowaste}"
DB_USER="${DB_USER:-zerowaste_app}"
RUN_SA_EMAIL="zero-waste-run-sa@${PROJECT_ID}.iam.gserviceaccount.com"
IMAGE_TAG="${IMAGE_TAG:-$(date +%Y%m%d-%H%M%S)}"
IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT_ID}/${AR_REPO}/${SERVICE_NAME}:${IMAGE_TAG}"

# 1. Ensure active project and region are set
echo "# Configure gcloud project and Cloud Run region"
gcloud config set project "${PROJECT_ID}"
gcloud config set run/region "${REGION}"

# 2. Ensure Cloud SQL instance is running so schema migrations succeed on boot
echo "# Ensure Cloud SQL instance ${SQL_INSTANCE} is started"
gcloud sql instances patch "${SQL_INSTANCE}" \
  --activation-policy=ALWAYS \
  --project="${PROJECT_ID}"

INSTANCE_CONNECTION_NAME="$(gcloud sql instances describe "${SQL_INSTANCE}" \
  --project="${PROJECT_ID}" \
  --format="value(connectionName)")"
echo "# Resolved Cloud SQL connection name: ${INSTANCE_CONNECTION_NAME}"

# 3. Build and push container image via Cloud Build (no local Docker daemon required)
echo "# Build and push container image to Artifact Registry: ${IMAGE_URI}"
gcloud builds submit \
  --tag "${IMAGE_URI}" \
  --project="${PROJECT_ID}" \
  .

# 4. Deploy single-container FastAPI + React SPA to Cloud Run (min-instances=0 for $5 budget)
echo "# Deploy ${SERVICE_NAME} to Cloud Run in ${REGION}"
gcloud run deploy "${SERVICE_NAME}" \
  --image="${IMAGE_URI}" \
  --region="${REGION}" \
  --project="${PROJECT_ID}" \
  --service-account="${RUN_SA_EMAIL}" \
  --allow-unauthenticated \
  --port=8080 \
  --cpu=1 \
  --memory=512Mi \
  --min-instances=0 \
  --max-instances=2 \
  --concurrency=40 \
  --add-cloudsql-instances="${INSTANCE_CONNECTION_NAME}" \
  --set-env-vars="GOOGLE_CLOUD_PROJECT=${PROJECT_ID},GOOGLE_CLOUD_REGION=${REGION},FIREBASE_PROJECT_ID=${PROJECT_ID},SQL_HOST=/cloudsql/${INSTANCE_CONNECTION_NAME},SQL_DB_NAME=${DB_NAME},SQL_USER=${DB_USER},GEMINI_MODEL=gemini-2.5-flash" \
  --set-secrets="GEMINI_API_KEY=gemini-api-key:latest,SQL_PASSWORD=zerowaste-db-password:latest"

# 5. Fetch and display the live public HTTPS URL
SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" \
  --region="${REGION}" \
  --project="${PROJECT_ID}" \
  --format="value(status.url)")"

echo ""
echo "============================================================"
echo "Zero-Waste Deal AI deployed successfully!"
echo "Public URL: ${SERVICE_URL}"
echo "Health API: ${SERVICE_URL}/api/v1/health"
echo "============================================================"
echo ""

# 6. Run live smoke verification against the deployed public URL
if [[ -x "./infra/verify_live.sh" ]]; then
  ./infra/verify_live.sh "${SERVICE_URL}"
fi
