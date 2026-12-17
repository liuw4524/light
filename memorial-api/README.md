# memorial-api

爪迹纪念馆 API。Laravel，本地默认 SQLite。

从仓库根目录运行 `./scripts/setup.sh` 与 `./scripts/dev.sh`。M0 只提供：

```
GET /api/health
{"ok": true, "service": "memorial-api"}
```

浏览器源 `http://localhost:5173` 和 `http://127.0.0.1:5173` 始终允许跨域。更多源写在 `.env` 的 `CORS_ALLOWED_ORIGINS`。

不要在本里程碑添加纪念、照片或祭奠相关的表。
