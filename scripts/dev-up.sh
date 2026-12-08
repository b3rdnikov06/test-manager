#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
if [ ! -f .env ]; then
  cp .env.example .env
  printf '%s\n' 'Создан .env с локальными значениями из .env.example.' 'Для публикации и не локального запуска замените пароли.'
fi
set_env() {
  key=$1
  value=$2
  awk -v key="$key" -v value="$value" 'BEGIN { FS=OFS="="; found=0 } $1 == key { print key, value; found=1; next } { print } END { if (!found) print key, value }' .env > .env.tmp
  mv .env.tmp .env
}
mkdir -p .local
if ! grep -Eq '^JWT_PRIVATE_KEY_BASE64=.+$' .env || ! grep -Eq '^JWT_PUBLIC_KEY_BASE64=.+$' .env; then
  openssl genrsa -out .local/identity-private.pem 2048 >/dev/null 2>&1
  openssl rsa -in .local/identity-private.pem -pubout -out .local/identity-public.pem >/dev/null 2>&1
  set_env JWT_PRIVATE_KEY_BASE64 "$(base64 < .local/identity-private.pem | tr -d '\n')"
  set_env JWT_PUBLIC_KEY_BASE64 "$(base64 < .local/identity-public.pem | tr -d '\n')"
fi
if ! grep -Eq '^TEACHER_INVITE_CODE=.+$' .env; then
  set_env TEACHER_INVITE_CODE "$(openssl rand -hex 24)"
fi
if ! grep -Eq '^CATALOG_GRPC_SHARED_SECRET=.+$' .env; then
  set_env CATALOG_GRPC_SHARED_SECRET "$(openssl rand -hex 32)"
fi
chmod 600 .env
docker compose up --build -d --wait --wait-timeout 180
printf '\n%s\n' 'Сервисы запущены. Состояние: npm run dev:ps; логи: npm run dev:logs.'
