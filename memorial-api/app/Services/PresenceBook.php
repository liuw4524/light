<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;

/**
 * 用短时心跳估计正在逛的人数。不要求精确到每一个访客。
 */
final class PresenceBook
{
    public const TTL_SECONDS = 50;

    private const CACHE_KEY = 'memorial.presence';

    public function touch(string $visitorId): int
    {
        $now = time();
        $map = $this->fresh($now);
        $map[$visitorId] = $now;
        Cache::put(self::CACHE_KEY, $map, self::TTL_SECONDS * 3);

        return count($map);
    }

    public function count(): int
    {
        return count($this->fresh(time()));
    }

    /**
     * @return array<string, int>
     */
    private function fresh(int $now): array
    {
        $raw = Cache::get(self::CACHE_KEY, []);
        if (! is_array($raw)) {
            return [];
        }

        $map = [];
        foreach ($raw as $id => $seen) {
            if (! is_string($id) || $id === '') {
                continue;
            }
            if (! is_int($seen) && ! (is_string($seen) && preg_match('/^\d+$/', $seen) === 1)) {
                continue;
            }
            $at = (int) $seen;
            if ($now - $at <= self::TTL_SECONDS) {
                $map[$id] = $at;
            }
        }

        return $map;
    }
}
