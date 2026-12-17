<?php

namespace App\Support;

final class MemorialSettings
{
    public static function floorCapacity(): int
    {
        $capacity = (int) config('memorial.floor_capacity', 2068);

        return $capacity >= 1 ? $capacity : 2068;
    }

    public static function photoDisk(): string
    {
        $disk = config('memorial.photo_disk', 'public');

        return is_string($disk) && $disk !== '' ? $disk : 'public';
    }

    public static function photoCdnUrl(): ?string
    {
        $cdn = config('memorial.photo_cdn_url');
        if (! is_string($cdn)) {
            return null;
        }

        $cdn = rtrim(trim($cdn), '/');

        return $cdn === '' ? null : $cdn;
    }

    public static function photoMaxBytes(): int
    {
        $max = (int) config('memorial.photo_max_bytes', 5 * 1024 * 1024);

        return $max > 0 ? $max : 5 * 1024 * 1024;
    }
}
