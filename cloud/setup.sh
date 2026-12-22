#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
docker compose version
if [[ ! -e .env ]]; then
  read -rp '网站域名（如 ai.example.com，不加 https://） ' domain
  domain=${domain,,}
  [[ "$domain" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$ ]] || { echo '域名格式错误'; exit 1; }
  read -rsp '首次创建 admin 密码（至少 12 位，输入隐藏） ' pass; echo
  read -rsp '请再次输入密码 ' again; echo
  [[ ${#pass} -ge 12 && ${#pass} -le 128 && "$pass" = "$again" && "$pass" =~ [^[:space:]] && "$pass" != *"'"* && "$pass" != *'\'* ]] || { echo '两次密码须一致，12 至 128 位，不含单引号或反斜杠。'; exit 1; }
  read -rsp '北京百炼 API Key（回车跳过，填写即同意将授权资料发送百炼并产生调用费用） ' key; echo
  ai=0
  if [[ -n "$key" ]]; then
    [[ "$key" =~ ^[A-Za-z0-9_.-]+$ ]] || { echo '请核对 Key 格式'; exit 1; }
    ai=1
  fi
  set -C
  printf "CAMP_DOMAIN=%s\nCAMP_ADMIN_PASSWORD='%s'\nCAMP_AI=%s\nDASHSCOPE_API_KEY='%s'\nCAMP_MODEL=qwen-plus\nBAILIAN_BASE=https://dashscope.aliyuncs.com/compatible-mode/v1\n" "$domain" "$pass" "$ai" "$key" > .env
  unset pass again key
else
  echo '沿用已有 .env，未更改密码或密钥。'
fi
chmod 600 .env
docker compose config --quiet
docker compose up -d --build
docker compose ps
echo '用 docker compose logs --tail=50 查看启动进度。'
