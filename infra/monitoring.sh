#!/usr/bin/env bash
set -euo pipefail

# Zero-Waste Deal AI — Cloud Logging Metrics & Monitoring Alert Policies (Phase 6)
# Target Project: popup-991a91 | Region: asia-south1

PROJECT_ID="${PROJECT_ID:-popup-991a91}"
SERVICE_NAME="${SERVICE_NAME:-zero-waste-deal-ai}"
NOTIFICATION_CHANNEL_ID="${NOTIFICATION_CHANNEL_ID:-}"

echo "# Configure active project"
gcloud config set project "${PROJECT_ID}"

# 1. Create log-based metric for Cloud Run 5xx server errors
if ! gcloud logging metrics describe "zero_waste_5xx_errors" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  echo "# Create log-based metric zero_waste_5xx_errors"
  gcloud logging metrics create "zero_waste_5xx_errors" \
    --description="Counts HTTP 5xx responses from Zero-Waste Deal AI Cloud Run service" \
    --log-filter="resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"${SERVICE_NAME}\" AND httpRequest.status>=500" \
    --project="${PROJECT_ID}"
else
  echo "# Log metric zero_waste_5xx_errors already exists."
fi

# 2. Create Cloud Monitoring Alert Policy for 5xx error spikes
POLICY_FILE="$(mktemp)"
cat > "${POLICY_FILE}" <<EOF
{
  "displayName": "Zero-Waste Deal AI — Cloud Run 5xx Spike",
  "combiner": "OR",
  "conditions": [
    {
      "displayName": "5xx error rate > 5 in 5 minutes",
      "conditionThreshold": {
        "filter": "metric.type=\"logging.googleapis.com/user/zero_waste_5xx_errors\" AND resource.type=\"cloud_run_revision\"",
        "aggregations": [
          {
            "alignmentPeriod": "300s",
            "perSeriesAligner": "ALIGN_RATE"
          }
        ],
        "comparison": "COMPARISON_GT",
        "thresholdValue": 0.016,
        "duration": "60s",
        "trigger": {
          "count": 1
        }
      }
    }
  ],
  "enabled": true
}
EOF

if ! gcloud monitoring policies list --project="${PROJECT_ID}" --format="value(displayName)" | grep -qx "Zero-Waste Deal AI — Cloud Run 5xx Spike"; then
  echo "# Create Cloud Monitoring alert policy from ${POLICY_FILE}"
  if [[ -n "${NOTIFICATION_CHANNEL_ID}" ]]; then
    gcloud monitoring policies create \
      --policy-from-file="${POLICY_FILE}" \
      --notification-channels="${NOTIFICATION_CHANNEL_ID}" \
      --project="${PROJECT_ID}"
  else
    gcloud monitoring policies create \
      --policy-from-file="${POLICY_FILE}" \
      --project="${PROJECT_ID}"
  fi
else
  echo "# Monitoring alert policy already exists."
fi

rm -f "${POLICY_FILE}"
echo "Observability setup complete."
