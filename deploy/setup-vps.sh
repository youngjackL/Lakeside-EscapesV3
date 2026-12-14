#!/usr/bin/env bash
# First-time setup for a fresh Ubuntu 22.04/24.04 VPS. Run as root:  bash setup-vps.sh
# Installs Docker, opens only SSH/HTTP/HTTPS, adds swap, auto security updates and fail2ban.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run as root"; exit 1; }

apt-get update -y
DEBIAN_FRONTEND=noninteractive apt-get install -y docker.io docker-compose-v2 ufw fail2ban unattended-upgrades git
systemctl enable --now docker fail2ban

# Firewall: allow SSH BEFORE enabling, or you lock yourself out.
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp
ufw --force enable

# 1 GB swap so a small VPS survives builds
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
dpkg-reconfigure -f noninteractive unattended-upgrades
timedatectl set-timezone Africa/Nairobi

echo
echo "Done. Next:"
echo "  git clone <your repo> /opt/lakeside && cd /opt/lakeside/deploy"
echo "  cp .env.example .env && nano .env"
echo "  docker compose up -d --build"
