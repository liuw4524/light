# memorial-web

爪迹纪念馆前端。Vite + TypeScript + Three.js。

本地请从仓库根目录运行 `./scripts/setup.sh` 与 `./scripts/dev.sh`。说明见根目录 [README.md](../README.md)。

M2 渲染可走进的一楼纪念廊：建筑壳、按墙列表生成的壁龛、点击行走和 2D 纪念页。左上角仍显示 API 健康状态。3D 场景代码在 `src/scene/`，不直接发网络请求，统一走 `src/api/`。
