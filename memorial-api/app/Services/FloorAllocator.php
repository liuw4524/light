<?php

namespace App\Services;

use App\Models\Floor;
use App\Models\Memorial;
use App\Support\MemorialSettings;
use Illuminate\Database\UniqueConstraintViolationException;

/**
 * 只维护「当前层」：没有层就开 1F；当前层满了才开下一层。不预建空层。
 */
final class FloorAllocator
{
    /**
     * @return array{0: Floor, 1: int}
     */
    public function allocate(): array
    {
        $capacity = MemorialSettings::floorCapacity();

        $floor = Floor::query()->orderByDesc('number')->lockForUpdate()->first();
        if ($floor === null) {
            $floor = $this->open(1);
        }

        while (Memorial::query()->where('floor_id', $floor->id)->lockForUpdate()->count() >= $capacity) {
            $floor = $this->open($floor->number + 1);
        }

        $maxNiche = Memorial::query()->where('floor_id', $floor->id)->max('niche');
        $niche = $maxNiche === null ? 0 : ((int) $maxNiche + 1);

        return [$floor, $niche];
    }

    private function open(int $number): Floor
    {
        $existing = Floor::query()->where('number', $number)->lockForUpdate()->first();
        if ($existing !== null) {
            return $existing;
        }

        try {
            return Floor::query()->create(['number' => $number]);
        } catch (UniqueConstraintViolationException) {
            return Floor::query()->where('number', $number)->firstOrFail();
        }
    }
}
