#!/usr/bin/env bash
# 同时启动 Laravel（8000）和 Vite（5173）。Ctrl+C 会一起停掉。
# 兼容 bash 3.2。set -m 让两个服务各自成组，退出时连带停掉 php -S 和 Vite。
set -euo pipefail
set -m

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [ ! -d "$ROOT/memorial-web/node_modules" ] || [ ! -d "$ROOT/memorial-api/vendor" ]; then
  printf '依赖还没装。请先运行 ./scripts/setup.sh\n' >&2
  exit 1
fi

if [ ! -f "$ROOT/memorial-api/.env" ]; then
  printf '缺少 memorial-api/.env。请先运行 ./scripts/setup.sh\n' >&2
  exit 1
fi

API_PID=""
WEB_PID=""

stop_group() {
  pid="$1"
  if [ -n "$pid" ]; then
    kill -- "-$pid" >/dev/null 2>&1 || kill "$pid" >/dev/null 2>&1 || true
  fi
}

cleanup() {
  stop_group "$WEB_PID"
  stop_group "$API_PID"
}

trap cleanup EXIT INT TERM

printf '后端 http://127.0.0.1:8000/api/health\n'
(
  cd "$ROOT/memorial-api" || exit 1
  exec php artisan serve --host=127.0.0.1 --port=8000
) &
API_PID="$!"

printf '前端 http://127.0.0.1:5173\n'
(
  cd "$ROOT/memorial-web" || exit 1
  exec npm run dev -- --host 127.0.0.1 --port 5173
) &
WEB_PID="$!"

i=0
while [ "$i" -lt 25 ]; do
  if curl -sf -o /dev/null "http://127.0.0.1:8000/api/health"; then
    break
  fi
  if ! kill -0 "$API_PID" >/dev/null 2>&1; then
    printf '后端启动失败。若 8000 端口已被占用，请先停掉旧进程。\n' >&2
    exit 1
  fi
  i=$((i + 1))
  sleep 0.2
done

wait
