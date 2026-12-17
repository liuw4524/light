<?php

namespace App\Services;

use Illuminate\Support\Str;

/**
 * 明文编辑密钥只在创建响应里出现一次。库里只存 SHA-256。
 */
final class EditKey
{
    public static function generate(): string
    {
        return Str::random(48);
    }

    public static function hash(string $plain): string
    {
        return hash('sha256', $plain);
    }

    public static function verify(string $plain, string $hash): bool
    {
        return hash_equals($hash, self::hash($plain));
    }
}
