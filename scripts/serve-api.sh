#!/usr/bin/env bash
# 启动 memorial-api。bash 3.2 可用：不用关联数组、globstar。
# php artisan serve 会再拉起一个 php -S 来处理请求。系统默认 upload_max_filesize=2M，
# 大于 2MB 的照片会在进到应用的 5MB 校验之前被丢掉。
# PHP_INI_SCAN_DIR 在 artisan 的放行列表里，php -S 会带上它。
# 不要加 variables_order=EGPCS：那会让 artisan 丢掉外壳里的 FLOOR_CAPACITY 等变量。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${1:-127.0.0.1}"
PORT="${2:-8000}"
INI_DIR="$ROOT/memorial-api/php.d"

if [ -n "${PHP_INI_SCAN_DIR:-}" ]; then
  case "$PHP_INI_SCAN_DIR" in
    *:) export PHP_INI_SCAN_DIR="${PHP_INI_SCAN_DIR}${INI_DIR}" ;;
    *) export PHP_INI_SCAN_DIR="${PHP_INI_SCAN_DIR}:${INI_DIR}" ;;
  esac
else
  # 前导冒号表示保留系统 conf.d，再追加本目录，避免丢掉 sqlite、gd 等扩展。
  export PHP_INI_SCAN_DIR=":${INI_DIR}"
fi

cd "$ROOT/memorial-api"
exec php artisan serve --host="$HOST" --port="$PORT"
