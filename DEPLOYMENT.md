# Deployment Guide

AXON Mentor AI supports both **Google Cloud Run + Cloud Scheduler** and **Ubuntu Server Docker Compose**.

## Option 1: Google Cloud Run + Cloud Scheduler
1. Set secrets in Google Secret Manager or Cloud Run environment variables (`GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `OWNER_TELEGRAM_ID`, `SCHEDULER_AUTH_TOKEN`, `GITHUB_TOKEN`, `APP_BASE_URL`).
2. Run `bash deploy/cloud-run-deploy.sh` (or deploy directly from source via `gcloud run deploy`).
3. Register the Telegram webhook using the **Notifications** page in the web console or `POST /api/telegram/register-webhook` pointing to `https://<cloud-run-url>/api/telegram/webhook`.
4. Create the Cloud Scheduler HTTP job shown at the end of `deploy/cloud-run-deploy.sh` targeting `POST /api/scheduler/run` in timezone `Asia/Tashkent`.

## Option 2: Ubuntu Server + Docker Compose + Nginx
1. Install Docker Engine, Docker Compose plugin, and Nginx + Certbot on Ubuntu 22.04/24.04.
2. Copy `.env.example` to `.env` with real values (`chmod 600 .env`).
3. Start container:
   ```bash
   docker compose up -d --build
   ```
4. Copy `deploy/nginx.conf.example` to `/etc/nginx/sites-available/axon-mentor`, replace `axon.example.com`, enable TLS via `certbot --nginx`, and reload Nginx.
5. Store `SCHEDULER_AUTH_TOKEN=...` in `/etc/axon-mentor.env` (`chmod 600`) and run `sudo bash deploy/ubuntu-cron-setup.sh` to install `Asia/Tashkent` hourly triggers.
6. Register the Telegram webhook pointing to `https://axon.example.com/api/telegram/webhook`.

## Firebase Note
To deploy updated Firestore security rules independently:
```bash
npm run lint:rules
```
Deploy via AI Studio or Firebase CLI (`firebase deploy --only firestore:rules`).
