#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ ! -f .env ]; then
  cp .env.example .env
  printf '%s\n' 'Создан .env с локальными значениями из .env.example.' 'Для публикации и не локального запуска замените пароли.'
fi
docker compose up --build -d --wait --wait-timeout 180
printf '\n%s\n' 'Сервисы запущены. Состояние: npm run dev:ps; логи: npm run dev:logs.'
