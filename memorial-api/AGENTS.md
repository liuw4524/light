# memorial-api

爪迹纪念馆的 Laravel API。约束在仓库根目录 `.cursor/rules/project.mdc`，本地启动见根目录 `README.md`。

不要安装 Laravel Boost。PHP 版本以 `composer.json` 里的 `^8.3` 为准。当前做到 M5：健康检查、纪念、照片、墙列表、祭奠、验收命令 `php artisan memorial:eternal`，以及验收用模拟登录（`POST /api/auth/sim`）。不要接真实微信支付，也不要接真实微信授权。登录写在接口和 `memorial-web/src/ui/`，不要写进 `src/scene/`。
