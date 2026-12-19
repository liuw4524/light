<?php

/*
| 单层容量来自 FLOOR_CAPACITY。小于 1 或不是非负整数时回退到 2068，
| 避免配错以后每写一条就新开一层。
*/
$rawCapacity = env('FLOOR_CAPACITY', 2068);

if (is_int($rawCapacity) || (is_string($rawCapacity) && preg_match('/^\d+$/', $rawCapacity) === 1)) {
    $floorCapacity = (int) $rawCapacity;
} else {
    $floorCapacity = 2068;
}

if ($floorCapacity < 1) {
    $floorCapacity = 2068;
}

$rawRateMax = env('TRIBUTE_RATE_MAX', 5);
$tributeRateMax = (is_int($rawRateMax) || (is_string($rawRateMax) && preg_match('/^\d+$/', $rawRateMax) === 1))
    ? (int) $rawRateMax
    : 5;
if ($tributeRateMax < 1) {
    $tributeRateMax = 5;
}

$rawRateSeconds = env('TRIBUTE_RATE_SECONDS', 15);
$tributeRateSeconds = (is_int($rawRateSeconds) || (is_string($rawRateSeconds) && preg_match('/^\d+$/', $rawRateSeconds) === 1))
    ? (int) $rawRateSeconds
    : 15;
if ($tributeRateSeconds < 1) {
    $tributeRateSeconds = 15;
}

return [

    /*
    |--------------------------------------------------------------------------
    | 单层壁龛容量
    |--------------------------------------------------------------------------
    |
    | 从 1F 起步，当前层满了才开下一层。默认 2068。开发/验收用 FLOOR_CAPACITY
    | 调小，例如 3，即可看到第 4 条纪念落到 2F。
    |
    */

    'floor_capacity' => $floorCapacity,

    /*
    |--------------------------------------------------------------------------
    | 照片磁盘
    |--------------------------------------------------------------------------
    |
    | 本地默认 public（storage/app/public），详情里的 photo_url 走本机读取接口。
    | 生产把 MEMORIAL_PHOTO_DISK 改为 s3 或 cos，并配置对象存储。
    | MEMORIAL_PHOTO_CDN_URL 非空时，photo_url 直接指向该 CDN 前缀。
    |
    */

    'photo_disk' => env('MEMORIAL_PHOTO_DISK', 'public'),

    'photo_cdn_url' => env('MEMORIAL_PHOTO_CDN_URL'),

    'photo_max_bytes' => 5 * 1024 * 1024,

    /*
    |--------------------------------------------------------------------------
    | 祭奠防刷
    |--------------------------------------------------------------------------
    |
    | 同一访客在窗口内最多写下这么多次点烛、献花或留言。超出后接口返回
    | 「操作太快了，请稍后再试」，并且不会把蜡烛数、鲜花数或留言再写一遍。
    |
    */

    'tribute_rate_max' => $tributeRateMax,

    'tribute_rate_seconds' => $tributeRateSeconds,

    /*
    |--------------------------------------------------------------------------
    | 验收用模拟身份
    |--------------------------------------------------------------------------
    |
    | 只给验收登录使用，不是微信授权，也不能凭此注册新账号。
    | 同一个 identity 再次登录仍是同一个账号。称呼给界面显示。
    |
    */

    'sim_identities' => [
        'lincheng' => '林澄',
        'zhouwan' => '周晚',
    ],

];
