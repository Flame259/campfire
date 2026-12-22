#!/usr/bin/env bash
set -euo pipefail
if docker compose version >/dev/null 2>&1; then docker compose version; exit; fi
source /etc/os-release
[[ "$ID" = ubuntu && "$VERSION_ID" = 24.04 && "$EUID" = 0 ]] || { echo "仅用于全新 Ubuntu 24.04，请使用 sudo bash install-docker.sh"; exit 1; }
if command -v docker || command -v containerd || test -e /etc/apt/sources.list.d/docker.sources; then
 echo '已有容器环境，请按官方文档检查安装，避免冲突。'; exit 1
fi
apt-get update
apt-get install -y ca-certificates curl
install -d -m0755 /etc/apt/keyrings
curl --fail --silent --show-error --location https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod 644 /etc/apt/keyrings/docker.asc
cat >/etc/apt/sources.list.d/docker.sources <<REPO
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $VERSION_CODENAME
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
REPO
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin docker-buildx-plugin
systemctl enable --now docker
docker compose version
