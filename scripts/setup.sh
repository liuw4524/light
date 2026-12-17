#!/usr/bin/env bash
# 兼容 macOS 自带 bash 3.2：不要使用 globstar 或关联数组。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

need() {
  if ! command -v "$1" >/dev/null 2>&1; then
    printf '缺少命令：%s\n' "$1" >&2
    exit 1
  fi
}

need node
need npm
need php
need composer

printf '==> 安装前端依赖\n'
(cd "$ROOT/memorial-web" && npm install)

printf '==> 安装后端依赖\n'
(cd "$ROOT/memorial-api" && composer install --no-interaction --prefer-dist)

if [ ! -f "$ROOT/memorial-web/.env" ]; then
  cp "$ROOT/memorial-web/.env.example" "$ROOT/memorial-web/.env"
fi

if [ ! -f "$ROOT/memorial-api/.env" ]; then
  cp "$ROOT/memorial-api/.env.example" "$ROOT/memorial-api/.env"
fi

mkdir -p "$ROOT/memorial-api/database"
if [ ! -f "$ROOT/memorial-api/database/database.sqlite" ]; then
  touch "$ROOT/memorial-api/database/database.sqlite"
fi

if ! grep -q '^APP_KEY=base64:' "$ROOT/memorial-api/.env"; then
  (cd "$ROOT/memorial-api" && php artisan key:generate --force --no-interaction)
fi

printf '==> 准备本地数据库（SQLite）\n'
(cd "$ROOT/memorial-api" && php artisan migrate --force --no-interaction)

printf '初始化完成。下一步：./scripts/dev.sh\n'
printf '前端 http://127.0.0.1:5173\n'
printf '后端 http://127.0.0.1:8000/api/health\n'
