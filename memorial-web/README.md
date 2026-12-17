# memorial-web

爪迹纪念馆前端。Vite + TypeScript + Three.js。

本地请从仓库根目录运行 `./scripts/setup.sh` 与 `./scripts/dev.sh`。说明见根目录 [README.md](../README.md)。

M0 只渲染带灯光和轨道控制的地面场景，并在左上角显示 API 健康状态。3D 场景代码在 `src/scene/`，不直接发网络请求，统一走 `src/api/`。
