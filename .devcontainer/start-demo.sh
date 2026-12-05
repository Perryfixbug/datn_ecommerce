#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
: "${CODESPACE_NAME:?Chạy script trong GitHub Codespaces}"
: "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:?Thiếu tên miền chuyển tiếp Codespaces}"

pnpm_cmd=(npx --yes pnpm@10.33.4)
compose=(docker compose -p anha-codespaces)

# Chỉ tiến trình API nhận key dịch vụ từ Codespaces secrets.
declare -A api_secrets=()
for name in CLOUDINARY_CLOUD_NAME CLOUDINARY_API_KEY CLOUDINARY_API_SECRET \
  VNPAY_TMN_CODE VNPAY_HASH_SECRET VNPAY_PAYMENT_URL VNPAY_RETURN_URL \
  VNP_TMN_CODE VNP_HASH_SECRET VNP_URL VNP_RETURN_URL \
  SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASSWORD SMTP_FROM; do
  if [[ -v "$name" ]]; then
    api_secrets[$name]="${!name}"
    unset "$name"
  fi
done

if [[ ! -f apps/api/.env ]]; then
  db_password="$(openssl rand -hex 24)"
  jwt_secret="$(openssl rand -hex 32)"
  (
    umask 077
    cat >apps/api/.env <<EOF
POSTGRES_USER=app_user
POSTGRES_DB=furniture_ecommerce
POSTGRES_PASSWORD=$db_password
DATABASE_URL=postgresql://app_user:$db_password@127.0.0.1:55432/furniture_ecommerce?schema=public
REDIS_URL=redis://127.0.0.1:6379
JWT_SECRET=$jwt_secret
JWT_ACCESS_TTL_SECONDS=900
JWT_REFRESH_TTL_SECONDS=2592000
EOF
  )
fi

"${compose[@]}" up -d --wait postgres redis
"${pnpm_cmd[@]}" --filter api exec prisma migrate deploy
"${pnpm_cmd[@]}" --filter api build

if [[ "${1:-}" == "--seed" ]]; then
  (cd apps/api && node --env-file=.env --import tsx prisma/seed.ts)
fi

pids=()
stop_apps() {
  if (( ${#pids[@]} )); then
    kill "${pids[@]}" 2>/dev/null || true
    wait "${pids[@]}" 2>/dev/null || true
  fi
}
trap stop_apps EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

(
  cd apps/api
  for name in "${!api_secrets[@]}"; do
    export "$name=${api_secrets[$name]}"
  done
  export VNPAY_TMN_CODE="${VNPAY_TMN_CODE:-${VNP_TMN_CODE:-}}"
  export VNPAY_HASH_SECRET="${VNPAY_HASH_SECRET:-${VNP_HASH_SECRET:-}}"
  export VNPAY_PAYMENT_URL="${VNPAY_PAYMENT_URL:-${VNP_URL:-}}"
  export VNPAY_RETURN_URL="${VNPAY_RETURN_URL:-${VNP_RETURN_URL:-}}"
  exec node dist/apps/api/src/main.js
) &
pids+=("$!")
curl --silent --show-error --fail --retry 15 --retry-connrefused \
  --retry-delay 1 --max-time 5 http://127.0.0.1:4000/api/v1/health >/dev/null

url_for_port() {
  printf 'https://%s-%s.%s' "$CODESPACE_NAME" "$1" "$GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN"
}

export BACKEND_URL=http://127.0.0.1:4000
export NEXT_PUBLIC_STOREFRONT_URL="$(url_for_port 3000)"
export NEXT_PUBLIC_SELLER_URL="$(url_for_port 3001)"
export NEXT_TELEMETRY_DISABLED=1

build_and_start() {
  local app="$1" port="$2"
  local app_url
  app_url="$(url_for_port "$port")"
  NEXT_PUBLIC_APP_URL="$app_url" "${pnpm_cmd[@]}" --filter "$app" build
  (
    cd "apps/$app"
    export NEXT_PUBLIC_APP_URL="$app_url"
    exec node node_modules/next/dist/bin/next start -p "$port"
  ) &
  pids+=("$!")
}

build_and_start storefront 3000
build_and_start seller 3001
build_and_start admin 3002

printf '\nNgười mua: %s\nNgười bán: %s\nAdmin: %s\n' \
  "$NEXT_PUBLIC_STOREFRONT_URL" "$NEXT_PUBLIC_SELLER_URL" "$(url_for_port 3002)"
wait -n "${pids[@]}"
