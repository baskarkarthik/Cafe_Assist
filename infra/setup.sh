#!/usr/bin/env bash
set -euo pipefail

# Zero-Waste Deal AI — Idempotent Google Cloud Bootstrap Script (Phase 2)
# Target Project: popup-991a91 | Target Region: asia-south1 | Budget Cap: $5.00 USD

PROJECT_ID="${PROJECT_ID:-popup-991a91}"
REGION="${REGION:-asia-south1}"
AR_REPO="${AR_REPO:-zero-waste-repo}"
SQL_INSTANCE="${SQL_INSTANCE:-zero-waste-pg}"
DB_NAME="${DB_NAME:-zerowaste}"
DB_USER="${DB_USER:-zerowaste_app}"
BUCKET_NAME="${BUCKET_NAME:-${PROJECT_ID}-zerowaste-assets}"

RUN_SA_NAME="zero-waste-run-sa"
RUN_SA_EMAIL="${RUN_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
BUILD_SA_NAME="zero-waste-build-sa"
BUILD_SA_EMAIL="${BUILD_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

# Print each executed command and abort if GEMINI_API_KEY is missing
if [[ -z "${GEMINI_API_KEY:-}" ]]; then
  echo "ERROR: Export GEMINI_API_KEY before running infra/setup.sh (used to populate Secret Manager)."
  exit 1
fi

run_cmd() {
  local comment="$1"
  shift
  echo "# ${comment}"
  echo "+ $*"
  "$@"
}

# 1. Set active GCP project and default Cloud Run region
run_cmd "Set active GCP project to ${PROJECT_ID}" \
  gcloud config set project "${PROJECT_ID}"

run_cmd "Set default Cloud Run region to ${REGION}" \
  gcloud config set run/region "${REGION}"

# 2. Enable required Google Cloud and Firebase APIs (idempotent)
run_cmd "Enable Cloud Run, Cloud SQL, Secret Manager, Artifact Registry, Cloud Build, Gemini, Firebase Auth, Budgets, and Observability APIs" \
  gcloud services enable \
    run.googleapis.com \
    sqladmin.googleapis.com \
    secretmanager.googleapis.com \
    artifactregistry.googleapis.com \
    cloudbuild.googleapis.com \
    generativelanguage.googleapis.com \
    firebase.googleapis.com \
    identitytoolkit.googleapis.com \
    billingbudgets.googleapis.com \
    logging.googleapis.com \
    monitoring.googleapis.com \
    --project="${PROJECT_ID}"

# 3. Create dedicated least-privilege service accounts (never use default compute SA)
if ! gcloud iam service-accounts describe "${RUN_SA_EMAIL}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  run_cmd "Create Cloud Run runtime service account" \
    gcloud iam service-accounts create "${RUN_SA_NAME}" \
      --display-name="Zero-Waste Deal AI Runtime SA" \
      --project="${PROJECT_ID}"
fi

if ! gcloud iam service-accounts describe "${BUILD_SA_EMAIL}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  run_cmd "Create Cloud Build deployment service account" \
    gcloud iam service-accounts create "${BUILD_SA_NAME}" \
      --display-name="Zero-Waste Deal AI Build SA" \
      --project="${PROJECT_ID}"
fi

# 4. Bind least-privilege IAM roles to runtime and build service accounts
for role in roles/cloudsql.client roles/logging.logWriter roles/monitoring.metricWriter; do
  run_cmd "Grant ${role} to Cloud Run runtime SA" \
    gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
      --member="serviceAccount:${RUN_SA_EMAIL}" \
      --role="${role}" \
      --condition=None \
      --quiet
done

for role in roles/run.admin roles/artifactregistry.writer roles/logging.logWriter; do
  run_cmd "Grant ${role} to Cloud Build SA" \
    gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
      --member="serviceAccount:${BUILD_SA_EMAIL}" \
      --role="${role}" \
      --condition=None \
      --quiet
done

run_cmd "Allow Cloud Build SA to act as the Cloud Run runtime SA only" \
  gcloud iam service-accounts add-iam-policy-binding "${RUN_SA_EMAIL}" \
    --member="serviceAccount:${BUILD_SA_EMAIL}" \
    --role="roles/iam.serviceAccountUser" \
    --project="${PROJECT_ID}" \
    --quiet

# 5. Create Artifact Registry Docker repository in asia-south1
if ! gcloud artifacts repositories describe "${AR_REPO}" --location="${REGION}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  run_cmd "Create Artifact Registry Docker repository in ${REGION}" \
    gcloud artifacts repositories create "${AR_REPO}" \
      --repository-format=docker \
      --location="${REGION}" \
      --description="Container images for Zero-Waste Deal AI" \
      --project="${PROJECT_ID}"
fi

# 6. Create uniform-access Cloud Storage bucket for demo/static exports
if ! gcloud storage buckets describe "gs://${BUCKET_NAME}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  run_cmd "Create regional Cloud Storage bucket with uniform bucket-level access" \
    gcloud storage buckets create "gs://${BUCKET_NAME}" \
      --location="${REGION}" \
      --uniform-bucket-level-access \
      --project="${PROJECT_ID}"
fi

run_cmd "Grant objectAdmin on assets bucket to runtime SA only" \
  gcloud storage buckets add-iam-policy-binding "gs://${BUCKET_NAME}" \
    --member="serviceAccount:${RUN_SA_EMAIL}" \
    --role="roles/storage.objectAdmin" \
    --quiet

# 7. Create Cloud SQL PostgreSQL 16 instance (db-f1-micro, HDD 10GB, zonal to fit $5/mo demo budget)
if ! gcloud sql instances describe "${SQL_INSTANCE}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  run_cmd "Provision Cloud SQL PostgreSQL 16 db-f1-micro instance in ${REGION}" \
    gcloud sql instances create "${SQL_INSTANCE}" \
      --database-version=POSTGRES_16 \
      --edition=ENTERPRISE \
      --tier=db-f1-micro \
      --region="${REGION}" \
      --availability-type=zonal \
      --storage-type=HDD \
      --storage-size=10GB \
      --no-storage-auto-increase \
      --project="${PROJECT_ID}"
fi

# 8. Create application database and non-superuser application role
if ! gcloud sql databases describe "${DB_NAME}" --instance="${SQL_INSTANCE}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  run_cmd "Create ${DB_NAME} database inside ${SQL_INSTANCE}" \
    gcloud sql databases create "${DB_NAME}" \
      --instance="${SQL_INSTANCE}" \
      --project="${PROJECT_ID}"
fi

DB_PASSWORD="${DB_PASSWORD:-$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 24)}"
if ! gcloud sql users list --instance="${SQL_INSTANCE}" --project="${PROJECT_ID}" --format="value(name)" | grep -qx "${DB_USER}"; then
  run_cmd "Create PostgreSQL application user ${DB_USER}" \
    gcloud sql users create "${DB_USER}" \
      --instance="${SQL_INSTANCE}" \
      --password="${DB_PASSWORD}" \
      --project="${PROJECT_ID}"
else
  run_cmd "Sync PostgreSQL password for existing user ${DB_USER}" \
    gcloud sql users set-password "${DB_USER}" \
      --instance="${SQL_INSTANCE}" \
      --password="${DB_PASSWORD}" \
      --project="${PROJECT_ID}"
fi

# 9. Create Secret Manager secrets and bind access strictly to the runtime SA
create_or_update_secret() {
  local secret_name="$1"
  local secret_value="$2"

  if ! gcloud secrets describe "${secret_name}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
    run_cmd "Create Secret Manager secret ${secret_name}" \
      gcloud secrets create "${secret_name}" \
        --replication-policy="user-managed" \
        --locations="${REGION}" \
        --project="${PROJECT_ID}"
  fi

  echo "# Add latest secret version for ${secret_name} (value redacted)"
  printf '%s' "${secret_value}" | gcloud secrets versions add "${secret_name}" \
    --data-file=- \
    --project="${PROJECT_ID}" >/dev/null

  run_cmd "Grant runtime SA secretAccessor on ${secret_name}" \
    gcloud secrets add-iam-policy-binding "${secret_name}" \
      --member="serviceAccount:${RUN_SA_EMAIL}" \
      --role="roles/secretmanager.secretAccessor" \
      --project="${PROJECT_ID}" \
      --quiet
}

create_or_update_secret "gemini-api-key" "${GEMINI_API_KEY}"
create_or_update_secret "zerowaste-db-password" "${DB_PASSWORD}"

# 10. Configure $5.00 USD monthly budget alert at 50%, 90%, and 100%
BILLING_ACCOUNT="$(gcloud billing projects describe "${PROJECT_ID}" --format="value(billingAccountName)" | awk -F'/' '{print $2}')"
if [[ -n "${BILLING_ACCOUNT}" ]]; then
  if ! gcloud billing budgets list --billing-account="${BILLING_ACCOUNT}" --format="value(displayName)" | grep -qx "Zero-Waste Deal AI 5 USD Cap"; then
    run_cmd "Create $5.00 USD billing budget with 50%, 90%, and 100% alerts" \
      gcloud billing budgets create \
        --billing-account="${BILLING_ACCOUNT}" \
        --display-name="Zero-Waste Deal AI 5 USD Cap" \
        --budget-amount=5USD \
        --filter-projects="projects/${PROJECT_ID}" \
        --threshold-rule=percent=0.5 \
        --threshold-rule=percent=0.9 \
        --threshold-rule=percent=1.0
  else
    echo "# Billing budget 'Zero-Waste Deal AI 5 USD Cap' already exists."
  fi
else
  echo "WARNING: Could not detect linked billing account; create the $5 budget alert manually in Cloud Billing."
fi

echo ""
echo "Bootstrap complete for project ${PROJECT_ID} in ${REGION}."
echo "TIP: Run './infra/db_power.sh stop' whenever you are not actively testing/demoing to keep Cloud SQL within the $5/mo budget."
