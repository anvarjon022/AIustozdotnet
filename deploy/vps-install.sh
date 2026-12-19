#!/usr/bin/env bash
set -euo pipefail

# AXON Mentor AI — Ubuntu VPS quick setup script (Docker Compose + optional cron)
# Never hardcode tokens inside this script. Put them into .env interactively or beforehand.

if [ ! -f "docker-compose.yml" ]; then
  echo "Run this script from the project root directory."
  exit 1
fi

if [ ! -f ".env" ]; then
  cp .env.example .env
  chmod 600 .env
  echo "Created .env from .env.example (chmod 600)."

  read -rp "Domain (e.g. axon.example.com, leave empty to skip): " DOMAIN_VAL
  read -rsp "GEMINI_API_KEY: " GEMINI_VAL; echo
  read -rsp "TELEGRAM_BOT_TOKEN: " TG_TOKEN_VAL; echo
  read -rp "OWNER_TELEGRAM_ID (numeric): " TG_OWNER_VAL
  read -rsp "GITHUB_TOKEN (optional, Enter to skip): " GH_TOKEN_VAL; echo

  TG_SECRET_VAL="$(openssl rand -hex 32)"
  SCHED_TOKEN_VAL="$(openssl rand -hex 32)"

  set_kv() {
    local key="$1" val="$2"
    if grep -q "^${key}=" .env; then
      sed -i "s|^${key}=.*|${key}=\"${val}\"|" .env
    else
      printf '%s="%s"\n' "$key" "$val" >> .env
    fi
  }

  set_kv "NODE_ENV" "production"
  set_kv "GEMINI_API_KEY" "$GEMINI_VAL"
  set_kv "TELEGRAM_BOT_TOKEN" "$TG_TOKEN_VAL"
  set_kv "TELEGRAM_WEBHOOK_SECRET" "$TG_SECRET_VAL"
  set_kv "OWNER_TELEGRAM_ID" "$TG_OWNER_VAL"
  set_kv "SCHEDULER_AUTH_TOKEN" "$SCHED_TOKEN_VAL"
  if [ -n "$GH_TOKEN_VAL" ]; then
    set_kv "GITHUB_TOKEN" "$GH_TOKEN_VAL"
  fi
  if [ -n "$DOMAIN_VAL" ]; then
    set_kv "APP_BASE_URL" "https://${DOMAIN_VAL}"
  fi
  chmod 600 .env
fi

echo "Building and starting AXON Mentor AI..."
docker compose up -d --build

echo "Waiting for health check..."
for i in $(seq 1 15); do
  if curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
    echo "Health check OK: http://127.0.0.1:3000/api/health"
    break
  fi
  sleep 2
done

# Sync scheduler token into /etc/axon-mentor.env if running as root
if [ "$(id -u)" -eq 0 ]; then
  SCHED_LINE="$(grep '^SCHEDULER_AUTH_TOKEN=' .env || true)"
  if [ -n "$SCHED_LINE" ]; then
    printf '%s\n' "$SCHED_LINE" > /etc/axon-mentor.env
    chmod 600 /etc/axon-mentor.env
    bash deploy/ubuntu-cron-setup.sh
  fi
else
  echo "To install Asia/Tashkent cron, copy SCHEDULER_AUTH_TOKEN to /etc/axon-mentor.env (chmod 600) and run: sudo bash deploy/ubuntu-cron-setup.sh"
fi

echo "Done! Next: configure Nginx + Certbot HTTPS (deploy/nginx.conf.example), add your domain to Firebase Authorized Domains, and register the Telegram webhook."
