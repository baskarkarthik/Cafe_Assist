#!/usr/bin/env bash
set -euo pipefail

# Zero-Waste Deal AI — Cloud SQL Power Control (keeps db-f1-micro under $5/month)
# Usage: ./infra/db_power.sh [start|stop|status]

PROJECT_ID="${PROJECT_ID:-popup-991a91}"
SQL_INSTANCE="${SQL_INSTANCE:-zero-waste-pg}"
ACTION="${1:-status}"

case "${ACTION}" in
  start)
    # Start Cloud SQL instance for active testing or hackathon judging (~$0.015/hr)
    echo "# Starting Cloud SQL instance ${SQL_INSTANCE} in project ${PROJECT_ID}"
    gcloud sql instances patch "${SQL_INSTANCE}" \
      --activation-policy=ALWAYS \
      --project="${PROJECT_ID}"
    ;;
  stop)
    # Stop Cloud SQL instance when idle to stop per-hour compute charges
    echo "# Stopping Cloud SQL instance ${SQL_INSTANCE} in project ${PROJECT_ID}"
    gcloud sql instances patch "${SQL_INSTANCE}" \
      --activation-policy=NEVER \
      --project="${PROJECT_ID}"
    ;;
  status)
    # Inspect current Cloud SQL state and activation policy
    echo "# Checking status of Cloud SQL instance ${SQL_INSTANCE}"
    gcloud sql instances describe "${SQL_INSTANCE}" \
      --project="${PROJECT_ID}" \
      --format="table(name,region,settings.tier,state,settings.activationPolicy,connectionName)"
    ;;
  *)
    echo "Usage: $0 [start|stop|status]"
    exit 1
    ;;
esac
