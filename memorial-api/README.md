# memorial-api

爪迹纪念馆 API。Laravel，本地默认 SQLite。

从仓库根目录运行 `./scripts/setup.sh` 与 `./scripts/dev.sh`。

```
GET  /api/health
POST /api/memorials
GET  /api/memorials/{id 或 handle}
PUT  /api/memorials/{id 或 handle}     需要 X-Edit-Key 或 body edit_key
PATCH /api/memorials/{id 或 handle}
DELETE /api/memorials/{id 或 handle}
POST /api/memorials/{id}/photo         jpeg / png / webp，最大 5MB
GET  /api/memorials/{id}/photo
GET  /api/wall?floor=1
GET  /api/memorials/{id}/tributes
POST /api/memorials/{id}/tributes   kind=candle|flower|message
GET  /api/auth/sim                      验收身份：林澄 lincheng、周晚 zhouwan
POST /api/auth/sim                      验收登录，并合并本设备纪念
GET  /api/auth/me                       需要 Bearer
POST /api/auth/logout                   需要 Bearer
GET  /api/me/memorials                  当前账号的纪念
POST /api/me/memorials/claim            body.edit_key，补合并
```

创建纪念的响应里带一次明文 `edit_key`，库里只存哈希。照片默认写在 `public` 磁盘；生产把 `MEMORIAL_PHOTO_DISK` 改成 `s3` 或 `cos`。单层容量看 `FLOOR_CAPACITY`，默认 2068。当前层满了才插入下一层，查询墙列表不会预先建层。

照片接口最多收 5MB。PHP 还要能接住这个体积：`upload_max_filesize=6M`，`post_max_size=8M`，配置在 `php.d/uploads.ini`。本地请用仓库根目录的 `./scripts/serve-api.sh`（`dev.sh` / `smoke.sh` 已经会调用它）。`php artisan serve` 会再开一个进程处理请求；脚本用 `PHP_INI_SCAN_DIR` 把上述限制传给那个进程。部署到 php-fpm 时，把同样两项写进 FPM 使用的 php.ini，不要只改 CLI。

浏览器源 `http://localhost:5173` 和 `http://127.0.0.1:5173` 始终允许跨域。更多源写在 `.env` 的 `CORS_ALLOWED_ORIGINS`。

点烛、献花和留言会写入 `tributes`，并累加纪念上的蜡烛数、鲜花数。同一访客短时间连续操作会返回「操作太快了，请稍后再试」，不会把计数再加一次。没填称呼时会生成简短的中文昵称。长明灯仍只走验收命令，不接真实微信支付。验收登录是 `POST /api/auth/sim`，只接受林澄（`lincheng`）和周晚（`zhouwan`），不是微信授权。真实微信路由本轮不注册。纪念、蜡烛、鲜花和留言都没有到期时间。登录、合并和退出也不会删掉它们。
