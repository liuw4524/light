#!/usr/bin/env bash
# M0 验收：素材、构建、测试，以及一次真实的跨域健康检查。
# 兼容 bash 3.2。set -m 让后台任务单独成组，退出时能连带停掉 php -S。
set -euo pipefail
set -m

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
API_PID=""
BODY_FILE=""
HEADER_FILE=""

cleanup() {
  if [ -n "$API_PID" ]; then
    kill -- "-$API_PID" >/dev/null 2>&1 || kill "$API_PID" >/dev/null 2>&1 || true
  fi
  if [ -n "$BODY_FILE" ] && [ -f "$BODY_FILE" ]; then
    rm -f "$BODY_FILE"
  fi
  if [ -n "$HEADER_FILE" ] && [ -f "$HEADER_FILE" ]; then
    rm -f "$HEADER_FILE"
  fi
}

trap cleanup EXIT INT TERM

printf '==> 检查模型素材\n'
MODEL_COUNT="$(find "$ROOT/memorial-web/public/models" -type f -name '*.glb' | wc -l | tr -d ' ')"
if [ "$MODEL_COUNT" != "35" ]; then
  printf '期望 35 个 glb，实际 %s\n' "$MODEL_COUNT" >&2
  exit 1
fi

for dir in characters furniture gifts nature; do
  if [ ! -d "$ROOT/memorial-web/public/models/$dir" ]; then
    printf '缺少目录：public/models/%s\n' "$dir" >&2
    exit 1
  fi
done

CREDITS="$ROOT/memorial-web/public/models/CREDITS.md"
if [ ! -f "$CREDITS" ]; then
  printf '缺少 public/models/CREDITS.md\n' >&2
  exit 1
fi

for needle in antoine1germ sirkitree "CC-BY 3.0" teddy-bear.glb toy-mouse.glb yarn-ball.glb; do
  if ! grep -q "$needle" "$CREDITS"; then
    printf 'CREDITS.md 缺少：%s\n' "$needle" >&2
    exit 1
  fi
done

for file in gifts/teddy-bear.glb gifts/toy-mouse.glb gifts/yarn-ball.glb; do
  if [ ! -f "$ROOT/memorial-web/public/models/$file" ]; then
    printf '缺少需署名的模型：%s\n' "$file" >&2
    exit 1
  fi
done

printf '==> 确认场景目录没有直接请求\n'
if grep -R -n "fetch(" "$ROOT/memorial-web/src/scene"; then
  printf 'src/scene 不允许直接 fetch，请改走 src/api\n' >&2
  exit 1
fi

printf '==> 检查壁龛锚点覆盖默认单层容量\n'
(cd "$ROOT/memorial-web" && node --experimental-strip-types scripts/check-niche-layout.ts)

printf '==> 前端构建\n'
(cd "$ROOT/memorial-web" && npm run build)

printf '==> 后端测试\n'
(cd "$ROOT/memorial-api" && php artisan test)

printf '==> 启动 API 并检查跨域响应头\n'
(
  exec "$ROOT/scripts/serve-api.sh" 127.0.0.1 8000
) >/tmp/memorial-api-smoke.log 2>&1 &
API_PID="$!"

ready=0
i=0
while [ "$i" -lt 40 ]; do
  if curl -sf -o /dev/null "http://127.0.0.1:8000/api/health"; then
    ready=1
    break
  fi
  i=$((i + 1))
  sleep 0.2
done

if [ "$ready" -ne 1 ]; then
  printf 'memorial-api 没有在 8000 端口就绪\n' >&2
  cat /tmp/memorial-api-smoke.log >&2 || true
  exit 1
fi

check_origin() {
  origin="$1"
  BODY_FILE="$(mktemp)"
  HEADER_FILE="$(mktemp)"
  curl -sS -D "$HEADER_FILE" -o "$BODY_FILE" \
    -H "Origin: $origin" \
    -H "Accept: application/json" \
    "http://127.0.0.1:8000/api/health"
  php -r '
    $payload = json_decode((string) file_get_contents($argv[1]), true);
    $ok = is_array($payload)
      && ($payload["ok"] ?? null) === true
      && ($payload["service"] ?? null) === "memorial-api";
    if (!$ok) {
      fwrite(STDERR, "健康检查 JSON 不符合约定\n");
      exit(1);
    }
  ' "$BODY_FILE"
  if ! tr -d '\r' < "$HEADER_FILE" | grep -F "Access-Control-Allow-Origin: ${origin}" >/dev/null; then
    printf '来源 %s 没有拿到对应的 CORS 响应头\n' "$origin" >&2
    tr -d '\r' < "$HEADER_FILE" >&2
    exit 1
  fi
  rm -f "$BODY_FILE" "$HEADER_FILE"
  BODY_FILE=""
  HEADER_FILE=""
}

check_origin "http://127.0.0.1:5173"
check_origin "http://localhost:5173"

BODY_FILE="$(mktemp)"
HEADER_FILE="$(mktemp)"
curl -sS -D "$HEADER_FILE" -o /dev/null -X OPTIONS \
  -H "Origin: http://127.0.0.1:5173" \
  -H "Access-Control-Request-Method: GET" \
  "http://127.0.0.1:8000/api/health"
if ! tr -d '\r' < "$HEADER_FILE" | grep -F "Access-Control-Allow-Origin: http://127.0.0.1:5173" >/dev/null; then
  printf '预检请求没有返回 Vite 源的 CORS 头\n' >&2
  tr -d '\r' < "$HEADER_FILE" >&2
  exit 1
fi
rm -f "$BODY_FILE" "$HEADER_FILE"
BODY_FILE=""
HEADER_FILE=""

printf 'smoke 通过：35 个模型、前端构建、php artisan test、CORS 健康检查。\n'
