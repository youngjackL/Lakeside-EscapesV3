#!/usr/bin/env bash
# Nightly backup. Cron (as the user that runs docker):  30 2 * * * /opt/lakeside/deploy/backup.sh >> /var/log/lakeside-backup.log 2>&1
# 1) consistent SQLite copy (+ integrity check, 14-day pruning)  2) uploads archive  3) optional copy OFF the server.
set -euo pipefail
cd "$(dirname "$0")"
docker compose exec -T app node scripts/backup.js
docker compose exec -T app sh -c 'tar -czf /data/backups/uploads-$(date +%F).tgz -C /data uploads 2>/dev/null || true; find /data/backups -name "uploads-*.tgz" -mtime +14 -delete'
# Off-server copy is what actually protects you if the VPS dies. Example with rclone (Cloudflare R2 / Backblaze B2 / Google Drive):
#   docker run --rm -v deploy_lakeside_data:/data:ro -v ~/.config/rclone:/config/rclone rclone/rclone sync /data/backups remote:lakeside-backups
