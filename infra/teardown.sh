#!/usr/bin/env bash
set -euo pipefail

# Zero-Waste Deal AI — Safe Teardown Script (Phase 6)
# Removes Cloud Run, Cloud SQL, Artifact Registry, GCS bucket, Secrets, Monitoring, and SAs.
# Usage: CONFIRM_TEARDOWN=yes ./infra/teardown.sh

PROJECT_ID="${PROJECT_ID:-popup-991a91}"
REGION="${REGION:-asia-south1}"
SERVICE_NAME="${SERVICE_NAME:-zero-waste-deal-ai}"
AR_REPO="${AR_REPO:-zero-waste-repo}"
SQL_INSTANCE="${SQL_INSTANCE:-zero-waste-pg}"
BUCKET_NAME="${BUCKET_NAME:-${PROJECT_ID}-zerowaste-assets}"

RUN_SA_EMAIL="zero-waste-run-sa@${PROJECT_ID}.iam.gserviceaccount.com"
BUILD_SA_EMAIL="zero-waste-build-sa@${PROJECT_ID}.iam.gserviceaccount.com"

if [[ "${CONFIRM_TEARDOWN:-}" != "yes" ]]; then
  echo "WARNING: This permanently deletes Cloud Run, Cloud SQL (${SQL_INSTANCE}), Artifact Registry, GCS bucket, and Secrets in ${PROJECT_ID}."
  echo "Re-run with CONFIRM_TEARDOWN=yes ./infra/teardown.sh to proceed."
  exit 1
fi

echo "# 1. Delete Cloud Run service"
gcloud run services delete "${SERVICE_NAME}" \
  --region="${REGION}" \
  --project="${PROJECT_ID}" \
  --quiet || true

echo "# 2. Delete Cloud SQL instance (stops all storage & compute billing)"
gcloud sql instances delete "${SQL_INSTANCE}" \
  --project="${PROJECT_ID}" \
  --quiet || true

echo "# 3. Delete Artifact Registry repository"
gcloud artifacts repositories delete "${AR_REPO}" \
  --location="${REGION}" \
  --project="${PROJECT_ID}" \
  --quiet || true

echo "# 4. Delete Cloud Storage bucket and objects"
gcloud storage rm -r "gs://${BUCKET_NAME}" \
  --project="${PROJECT_ID}" \
  --quiet || true

echo "# 5. Delete Secret Manager secrets"
for secret in gemini-api-key zerowaste-db-password; do
  gcloud secrets delete "${secret}" \
    --project="${PROJECT_ID}" \
    --quiet || true
done

echo "# 6. Delete custom log metric"
gcloud logging metrics delete "zero_waste_5xx_errors" \
  --project="${PROJECT_ID}" \
  --quiet || true

echo "# 7. Remove custom service accounts"
for sa in "${RUN_SA_EMAIL}" "${BUILD_SA_EMAIL}"; do
  gcloud iam service-accounts delete "${sa}" \
    --project="${PROJECT_ID}" \
    --quiet || true
done

echo "Teardown complete for Zero-Waste Deal AI in ${PROJECT_ID}."
