<?php

$localViteOrigins = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
];

$configuredOrigins = array_values(array_filter(array_map(
    static fn (string $origin): string => trim($origin),
    explode(',', (string) env('CORS_ALLOWED_ORIGINS', '')),
), static fn (string $origin): bool => $origin !== ''));

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | 本地 Vite（5173）始终放行。CORS_ALLOWED_ORIGINS 用逗号追加其它源，
    | 例如局域网预览地址。不要改回「*」，否则浏览器不会回显具体 Origin。
    |
    */

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['*'],

    'allowed_origins' => array_values(array_unique([
        ...$localViteOrigins,
        ...$configuredOrigins,
    ])),

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => false,

];
