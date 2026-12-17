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
```

创建纪念的响应里带一次明文 `edit_key`，库里只存哈希。照片默认写在 `public` 磁盘；生产把 `MEMORIAL_PHOTO_DISK` 改成 `s3` 或 `cos`。单层容量看 `FLOOR_CAPACITY`，默认 2068。当前层满了才插入下一层，查询墙列表不会预先建层。

浏览器源 `http://localhost:5173` 和 `http://127.0.0.1:5173` 始终允许跨域。更多源写在 `.env` 的 `CORS_ALLOWED_ORIGINS`。

祭奠、长明灯购买、微信登录都不在本里程碑。纪念表没有到期时间。
