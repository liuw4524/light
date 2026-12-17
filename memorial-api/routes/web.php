<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'service' => 'memorial-api',
        'message' => '爪迹纪念馆 API。健康检查：GET /api/health',
    ]);
});
