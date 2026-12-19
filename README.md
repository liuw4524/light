# 爪迹 2.0 · 3D 宠物纪念馆

可以走进去的 3D 宠物纪念馆。访客在大厅里看壁龛、点蜡烛、献花、留言；主人免登录建档。核心纪念页免费，已经留下的蜡烛和留言不会因为停付被删掉。

体验结构参考 Light a Paw。建筑、界面、文案和模型都不照搬：场景程序化搭建，道具使用 CC0 / CC-BY 3.0 素材，并在致谢中保留署名。

界面只做简体中文，不做多语言。

## 全局约束

1. **当前做到 M0–M5。** 1F 大厅、纪念壁龛、宠物详情 3D 展示柜、免登录建档 / 点烛 / 献花 / 留言、长明灯模拟开关、验收用模拟登录、从小程序打开纪念馆网页。真实微信支付（T15）和真实微信授权仍后置。模拟登录不要做成正式上线后的公开登录。登录不要写进 `src/scene/`。
2. **纯中文。** 不引入 i18n 或自动翻译。
3. **动态楼层。** 从 1F 起步，当前层满了再开下一层。单层容量由 `FLOOR_CAPACITY` 决定，默认 2068。开发或验收时把它改小（例如 3），连续创建纪念就能看到新层。
4. **版权边界。** 不复制 Light a Paw 的模型、贴图和文案。三个 CC-BY 3.0 模型（Bear / antoine1germ，Yarn Ball v2 与 Toy Mouse / sirkitree，经由 Poly Pizza）必须出现在后续的关于/致谢页。清单见 `memorial-web/public/models/CREDITS.md`。
5. **永久。** 核心纪念页和已产生的蜡烛、留言，停付也不删除。
6. **前后端解耦。** `memorial-web/src/scene/` 不直接发请求，统一走 `src/api/`。后端按里程碑建表，不提前加业务表。

## 目录

```
docs/                         产品、场景、架构报告与开发任务书
scripts/                      setup.sh、dev.sh、smoke.sh
memorial-web/                 Vite + TypeScript + Three.js
  src/scene/                  纪念廊建筑壳、壁龛墙、点击行走
  src/ui/                     页面角标与后续 HUD
  src/api/client.ts           唯一的请求入口
  src/state/                  M1 起存放楼层、选中纪念、访客身份
  public/models/              44 个自包含 glb 与 CREDITS.md
memorial-api/                 Laravel API（PHP 8.3，本地默认 SQLite）
  routes/api.php              健康检查、纪念建档、照片、按层墙列表
```

## 环境

- Node.js 22+、npm
- PHP 8.3+（扩展：curl、mbstring、xml、zip、sqlite、bcmath）
- Composer 2
- 照片上传：`upload_max_filesize=6M`，`post_max_size=8M`。应用本身只收 5MB，这两项要更大，multipart 才放得下。系统默认常常是 `upload_max_filesize=2M`，大于 2MB 的文件会在进应用之前被丢掉。

本地默认数据库是 SQLite，不需要 MySQL 或 Redis。要改用 MySQL 时，编辑 `memorial-api/.env`：把 `DB_CONNECTION` 设为 `mysql`，并填写 `DB_HOST`、`DB_PORT`、`DB_DATABASE`、`DB_USERNAME`、`DB_PASSWORD`。

## 本地启动

在仓库根目录：

```bash
./scripts/setup.sh
./scripts/dev.sh
```

- 前端：<http://127.0.0.1:5173>
- 后端：<http://127.0.0.1:8000/api/health>

`./scripts/dev.sh` 和 `./scripts/smoke.sh` 通过 `./scripts/serve-api.sh` 启动 `php artisan serve`。这个脚本会加载 `memorial-api/php.d/uploads.ini`（6M / 8M），并让真正处理请求的 `php -S` 用上它。只把限制写进文档、或只改当前命令行进程，网页上传仍然会停在 2MB。

部署到 php-fpm 或其他 SAPI 时，在该站点实际使用的 `php.ini` 或 `conf.d` 里写上同样的两项。改 CLI 的 php.ini 不会作用到 FPM。

浏览器左上角应显示「已连接」。画面是一楼纪念廊：石砌前院、月门和壁龛墙，不再是一块灰平面。底部提示「点击地面行走 · 拖动环顾」。点地面，角色走到落点，镜头跟在身后；拖拽环顾，滚轮调整距离，镜头不会穿到地下。点已有纪念的相框，或从「我的纪念」点进去，会进入这只宠物的 3D 玻璃展示柜。柜里可以放大缩小，左右切到同一层相邻的纪念，点返回回到一楼大厅。点空位相框不会进入展示柜。展示柜里仍可以点烛、献花、留言。点墙上的蜡烛会亮起烛火和暖光，并记入这份纪念的蜡烛数。右上角可以免登录添加宠物、打开「我的纪念」。控制台会打印壁龛锚点数量，默认单层容量 2068。

## 长明灯（验收）

普通访客界面没有开启长明灯的入口，也没有关闭入口。验收时在 `memorial-api` 目录执行：

```bash
php artisan memorial:eternal 纪念编号
```

只把这一只标为常亮。刷新后，展示柜和一楼墙上这只相框保持常亮，旁边的纪念不会跟着亮，蜡烛数也不变。再次执行仍保持常亮。编号不存在时提示「没有找到这只纪念，没有开启任何长明灯。」，并且不会点亮任何纪念。没有到期时间。

只跑验收、不留下开发服务器：

```bash
./scripts/smoke.sh
```

`smoke.sh` 会检查 44 个模型、确认场景目录没有直接请求、执行 `npm run build` 和 `php artisan test`，并临时启动 API 核对健康检查与 CORS 响应头。

## 里程碑

| 阶段 | 内容 | 本仓库状态 |
| --- | --- | --- |
| M0 | Monorepo、Three.js 空大厅、`GET /api/health`、CORS、素材就位 | 已完成 |
| M1 | 纪念建档 API、照片、按层壁龛列表；满层动态开下一层 | 已完成 |
| M2 | 可走的大厅壳、壁龛墙、点击行走与点选 | 已完成 |
| M3 | 点烛、献花、留言，以及免登录建档闭环 | 已完成 |
| M4 | 详情 3D 展示柜；长明灯模拟开关，停付不撤 | 已完成 |
| M5 | 验收用模拟登录；「我的纪念」合并到账号；从小程序打开纪念馆网页 | 当前 |

T15 真实微信支付不在上表的验收内。真实微信授权也不在本轮。验收登录只接受两个模拟身份，见下方说明。

## 验收用模拟登录

大厅左上方有「验收用模拟登录 · 未接通微信」。点「模拟登录」，再选一个身份：

| 验收身份 | 中文称呼 | 标识 |
| --- | --- | --- |
| 第一个 | 林澄 | `lincheng` |
| 第二个 | 周晚 | `zhouwan` |

同一个身份再次进入，仍是同一个账号。林澄和周晚的「我的纪念」互不可见。登录后左上方变成「已登录 · 林澄」或「已登录 · 周晚」，可以点「退出」。刷新后仍保持这次登录。

登录成功后，这台设备「我的纪念」里已有的纪念会合并进该账号。已登录时新建的纪念直接归到当前账号，同时仍发放编辑密钥。不在本设备列表里的纪念，可以在已登录的「我的纪念」里凭编辑密钥补合并。密钥错误不会合并。已经属于另一个账号的纪念不能改到当前账号。退出后，「我的纪念」回到本设备自己的列表。

不登录仍可逛一楼、建档、点烛、献花、留言，并凭编辑密钥修改。

## 从小程序打开纪念馆

爪迹小程序前端不在本仓库。已核对：`liuw4524/zj` 只有 Laravel 后端，`liuw4524/cxkj2026` 的 miniapp 是全景小程序，`liuw4524/hyqx` 是海悦轻享。因此小程序里的「宠物纪念馆」按钮本轮未完成，本仓库也不新建一套小程序。

纪念馆这一侧已经能按「从小程序打开」进入，并落在一楼大厅。把 `{原点}` 换成纪念馆网页地址（本地是 `http://127.0.0.1:5173`）：

- 匿名访客：`{原点}/?from=miniprogram`
- 带验收登录态「林澄」：`{原点}/?from=miniprogram&sim=lincheng`
- 带验收登录态「周晚」：`{原点}/?from=miniprogram&sim=zhouwan`

`sim` 只在带有 `from=miniprogram` 时生效。小程序里优先用 web-view 打开上面的地址。若后台配不了业务域名，再提示用户复制链接自行打开，不要留空白页，也不要打断寻宠。正式微信登录以后再把 `sim` 换成一次性 token。本轮不要把这条地址当成公开注册入口。

## 素材署名

`memorial-web/public/models/` 里的署名素材包是 35 个自包含 `.glb`（贴图已内嵌）。其中 32 个为 CC0，3 个为 CC-BY 3.0，必须署名：

> 3D models: "Bear" by antoine1germ, "Yarn Ball v2" and "Toy Mouse" by sirkitree, licensed under CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/), via Poly Pizza (https://poly.pizza).

对应文件：`gifts/teddy-bear.glb`、`gifts/yarn-ball.glb`、`gifts/toy-mouse.glb`。
