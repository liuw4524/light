<?php

use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\MemorialController;
use App\Http\Controllers\Api\MemorialPhotoController;
use App\Http\Controllers\Api\TributeController;
use App\Http\Controllers\Api\WallController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class);

Route::post('/memorials', [MemorialController::class, 'store']);
Route::get('/memorials/{memorial}', [MemorialController::class, 'show']);
Route::match(['put', 'patch'], '/memorials/{memorial}', [MemorialController::class, 'update']);
Route::delete('/memorials/{memorial}', [MemorialController::class, 'destroy']);

Route::post('/memorials/{memorial}/photo', [MemorialPhotoController::class, 'store']);
Route::get('/memorials/{memorial}/photo', [MemorialPhotoController::class, 'show'])
    ->name('memorials.photo');

Route::get('/wall', [WallController::class, 'index']);

Route::get('/memorials/{memorial}/tributes', [TributeController::class, 'index']);
Route::post('/memorials/{memorial}/tributes', [TributeController::class, 'store']);

/*
 * 长明灯不是访客接口。验收只在服务器上执行：
 *   php artisan memorial:eternal {纪念编号}
 * eternal 只是纪念上的标记，没有到期清除，也没有访客自行关闭的入口。
 *
 * 扩展点（更后面的里程碑再实现，这里不注册路由）：
 * - POST /api/auth/wechat
 *   微信登录。用临时 code 换会话，再把免登录建档时的编辑密钥合并到账号。
 * - 小程序跳转
 *   小程序打开本站时可以带一次性 token 兑换登录态；没有 token 时仍允许匿名参观。
 */
