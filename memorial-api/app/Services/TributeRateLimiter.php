<?php

namespace App\Services;

use App\Support\MemorialSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

/**
 * 同一访客短时间里连续点烛、献花、留言时拦住，避免把计数刷上去。
 */
final class TributeRateLimiter
{
    public const MESSAGE = '操作太快了，请稍后再试';

    public function deny(Request $request, ?string $visitorId): ?JsonResponse
    {
        $key = $this->key($request, $visitorId);
        $max = MemorialSettings::tributeRateMax();

        if (RateLimiter::tooManyAttempts($key, $max)) {
            return response()->json([
                'message' => self::MESSAGE,
            ], 429);
        }

        RateLimiter::hit($key, MemorialSettings::tributeRateSeconds());

        return null;
    }

    private function key(Request $request, ?string $visitorId): string
    {
        if (is_string($visitorId) && $visitorId !== '') {
            return 'tribute:visitor:'.$visitorId;
        }

        return 'tribute:ip:'.($request->ip() ?? 'unknown');
    }
}
