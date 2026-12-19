#!/usr/bin/env bash
set -euo pipefail

# Installs Asia/Tashkent cron triggers calling the local AXON Mentor AI container.
# Export SCHEDULER_AUTH_TOKEN in /etc/axon-mentor.env (chmod 600) first.

cat <<'EOF' > /etc/cron.d/axon-mentor-ai
SHELL=/bin/sh
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin
CRON_TZ=Asia/Tashkent

0 8,9,10,11,14,15,16,17,19,20,21,22 * * * root sh -c 'set -a && . /etc/axon-mentor.env && set +a && curl -fsS -X POST -H "Authorization: Bearer $SCHEDULER_AUTH_TOKEN" http://127.0.0.1:3000/api/scheduler/run' >> /var/log/axon-scheduler.log 2>&1
EOF
chmod 644 /etc/cron.d/axon-mentor-ai
echo "Cron installed at /etc/cron.d/axon-mentor-ai"
