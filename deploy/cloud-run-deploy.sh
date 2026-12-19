#!/usr/bin/env bash
set -euo pipefail

# Example Google Cloud Run + Cloud Scheduler deployment script
# Replace placeholders before executing. Never commit real secrets.

PROJECT_ID="${FIREBASE_PROJECT_ID:-gen-lang-client-0812197153}"
REGION="${GCP_REGION:-asia-northeast1}"
SERVICE_NAME="axon-mentor-ai"

echo "Deploying ${SERVICE_NAME} to Cloud Run (${REGION})..."
gcloud run deploy "${SERVICE_NAME}" \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --source . \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,DEFAULT_TIMEZONE=Asia/Tashkent,GEMINI_FAST_MODEL=gemini-helium,GEMINI_REASONING_MODEL=gemini-helium"

SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" --project "${PROJECT_ID}" --region "${REGION}" --format='value(status.url)')"
echo "Service URL: ${SERVICE_URL}"

echo "To schedule hourly accountability ticks (Asia/Tashkent):"
echo "gcloud scheduler jobs create http axon-hourly-tick \\"
echo "  --schedule='0 8,9,10,11,14,15,16,17,19,20,21,22 * * *' \\"
echo "  --time-zone='Asia/Tashkent' \\"
echo "  --uri='${SERVICE_URL}/api/scheduler/run' \\"
echo "  --http-method=POST \\"
echo "  --headers='Authorization=Bearer YOUR_SCHEDULER_AUTH_TOKEN'"
