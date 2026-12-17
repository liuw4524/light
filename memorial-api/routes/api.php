<?php

use App\Http\Controllers\Api\HealthController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class);

/*
 * 扩展点（M5 再实现，首期不注册这些路由）：
 * - POST /api/auth/wechat
 *   微信登录。用临时 code 换会话，再把免登录建档时的编辑密钥合并到账号。
 * - 小程序跳转
 *   小程序打开本站时可以带一次性 token 兑换登录态；没有 token 时仍允许匿名参观。
 */
