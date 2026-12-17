<?php

namespace App\Services;

use App\Models\Memorial;
use Illuminate\Support\Str;

/**
 * handle = 名字的可读片段 + 短码，全局唯一。中文名字原样保留。
 */
final class HandleGenerator
{
    public function make(string $petName): string
    {
        $base = $this->base($petName);

        for ($attempt = 0; $attempt < 8; $attempt++) {
            $length = $attempt < 6 ? 4 : 8;
            $handle = $base.'-'.Str::lower(Str::random($length));
            if (! Memorial::query()->where('handle', $handle)->exists()) {
                return $handle;
            }
        }

        return $base.'-'.Str::lower(Str::random(12));
    }

    private function base(string $petName): string
    {
        $base = trim($petName);
        $base = preg_replace('/[^\p{L}\p{N}]+/u', '-', $base) ?? '';
        $base = preg_replace('/-+/', '-', $base) ?? '';
        $base = trim($base, '-');

        if (mb_strlen($base) > 32) {
            $base = rtrim(mb_substr($base, 0, 32), '-');
        }

        return $base === '' ? '宠物' : $base;
    }
}
