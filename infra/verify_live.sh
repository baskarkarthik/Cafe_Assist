#!/usr/bin/env bash
set -euo pipefail

# Zero-Waste Deal AI — Live Deployment Smoke Verification
# Usage: ./infra/verify_live.sh https://your-service-url.a.run.app

BASE_URL="${1:-}"
if [[ -z "${BASE_URL}" ]]; then
  echo "Usage: $0 <CLOUD_RUN_URL>"
  exit 1
fi
BASE_URL="${BASE_URL%/}"

echo "Verifying live deployment at ${BASE_URL}..."

# 1. Frontend SPA root returns HTTP 200
HTTP_ROOT="$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/")"
echo "GET / -> HTTP ${HTTP_ROOT}"
test "${HTTP_ROOT}" -eq 200

# 2. Health endpoint confirms database & Gemini secret availability
HEALTH_JSON="$(curl -fsS "${BASE_URL}/api/v1/health")"
echo "GET /api/v1/health -> ${HEALTH_JSON}"
echo "${HEALTH_JSON}" | grep -q '"status":"ok"'

# 3. Public deals endpoint returns seeded INR deals
DEALS_JSON="$(curl -fsS "${BASE_URL}/api/v1/deals/public")"
echo "GET /api/v1/deals/public -> $(echo "${DEALS_JSON}" | head -c 180)..."
echo "${DEALS_JSON}" | grep -q '"deal_price_paise"'

# 4. Protected admin endpoint rejects unauthenticated requests with 401
HTTP_ADMIN_UNAUTH="$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/api/v1/items")"
echo "GET /api/v1/items (unauthenticated) -> HTTP ${HTTP_ADMIN_UNAUTH}"
test "${HTTP_ADMIN_UNAUTH}" -eq 401

# 5. Analytics summary endpoint responds cleanly
ANALYTICS_JSON="$(curl -fsS "${BASE_URL}/api/v1/analytics/summary")"
echo "GET /api/v1/analytics/summary -> ${ANALYTICS_JSON}"
echo "${ANALYTICS_JSON}" | grep -q '"revenue_recovered_paise"'

echo ""
echo "Live deployment verification PASSED at ${BASE_URL}"
