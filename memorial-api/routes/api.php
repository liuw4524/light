<?php

use App\Http\Controllers\Api\AccountMemorialController;
use App\Http\Controllers\Api\FloorController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\MemorialController;
use App\Http\Controllers\Api\MemorialPhotoController;
use App\Http\Controllers\Api\NowController;
use App\Http\Controllers\Api\PresenceController;
use App\Http\Controllers\Api\SimAuthController;
use App\Http\Controllers\Api\TributeController;
use App\Http\Controllers\Api\WallController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class);

Route::post('/memorials', [MemorialController::class, 'store'])->middleware('account');
Route::get('/memorials/{memorial}', [MemorialController::class, 'show']);
Route::match(['put', 'patch'], '/memorials/{memorial}', [MemorialController::class, 'update']);
Route::delete('/memorials/{memorial}', [MemorialController::class, 'destroy']);

Route::post('/memorials/{memorial}/photo', [MemorialPhotoController::class, 'store']);
Route::get('/memorials/{memorial}/photo', [MemorialPhotoController::class, 'show'])
    ->name('memorials.photo');

Route::get('/wall', [WallController::class, 'index']);
Route::get('/floors', [FloorController::class, 'index']);
Route::get('/now', NowController::class);
Route::post('/presence', [PresenceController::class, 'store']);

Route::get('/memorials/{memorial}/tributes', [TributeController::class, 'index']);
Route::post('/memorials/{memorial}/tributes', [TributeController::class, 'store']);

Route::get('/auth/sim', [SimAuthController::class, 'identities']);
Route::post('/auth/sim', [SimAuthController::class, 'login']);
Route::get('/auth/me', [SimAuthController::class, 'me'])->middleware('account:required');
Route::post('/auth/logout', [SimAuthController::class, 'logout'])->middleware('account:required');

Route::get('/me/memorials', [AccountMemorialController::class, 'index'])->middleware('account:required');
Route::post('/me/memorials/claim', [AccountMemorialController::class, 'claim'])->middleware('account:required');

/*
 * 长明灯不是访客接口。验收只在服务器上执行：
 *   php artisan memorial:eternal {纪念编号}
 * eternal 只是纪念上的标记，没有到期清除，也没有访客自行关闭的入口。
 *
 * 验收登录是 POST /api/auth/sim，只接受配置里的模拟身份（林澄 lincheng、周晚 zhouwan）。
 * 不是微信授权，也不要做成正式上线后的公开注册。
 *
 * 小程序打开纪念馆网页（小程序前端不在本仓库，入口按钮另记未完成）：
 *   {纪念馆原点}/?from=miniprogram
 *   {纪念馆原点}/?from=miniprogram&sim=lincheng
 *   {纪念馆原点}/?from=miniprogram&sim=zhouwan
 * sim 只在 from=miniprogram 时由网页换成验收登录态。没有 sim 时仍是匿名访客，落在一楼大厅。
 *
 * 大厅人数和动态（无 socket）：
 *   POST /api/presence  { visitor_id }  记下这位访客还在逛
 *   GET  /api/now       { online, recent:[{author,pet_name,kind,at}] }
 *   动态只列真实的点烛，没有记录时 recent 为空。
 *
 * 已存在的楼层：GET /api/floors。查询不会预建空的二楼。
 *
 * 扩展点（真实微信仍不在本轮）：
 * - POST /api/auth/wechat
 *   以后用临时 code 换会话。本轮不注册这条路由。
 */
