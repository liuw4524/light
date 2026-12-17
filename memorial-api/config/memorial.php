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

];
