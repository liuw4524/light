<?php

namespace App\Services;

use App\Models\Memorial;
use App\Support\MemorialSettings;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\RedirectResponse;

final class MemorialPhotoStore
{
    public function store(Memorial $memorial, string $bytes, string $extension): void
    {
        $disk = Storage::disk(MemorialSettings::photoDisk());
        $version = $memorial->photo_v + 1;
        $path = sprintf('memorials/%d/photo-%d.%s', $memorial->id, $version, $extension);
        $previous = $memorial->photo_path;

        $disk->put($path, $bytes);

        $memorial->forceFill([
            'photo_path' => $path,
            'photo_v' => $version,
            'has_photo' => true,
        ])->save();

        if (is_string($previous) && $previous !== '' && $previous !== $path) {
            $disk->delete($previous);
        }
    }

    public function delete(Memorial $memorial): void
    {
        if (! is_string($memorial->photo_path) || $memorial->photo_path === '') {
            return;
        }

        Storage::disk(MemorialSettings::photoDisk())->delete($memorial->photo_path);
    }

    public function url(Memorial $memorial): ?string
    {
        if (! $memorial->has_photo || ! is_string($memorial->photo_path) || $memorial->photo_path === '') {
            return null;
        }

        $cdn = MemorialSettings::photoCdnUrl();
        if ($cdn !== null) {
            return $cdn.'/'.ltrim($memorial->photo_path, '/').'?v='.$memorial->photo_v;
        }

        if (MemorialSettings::photoDisk() !== 'public') {
            return Storage::disk(MemorialSettings::photoDisk())->url($memorial->photo_path).'?v='.$memorial->photo_v;
        }

        return route('memorials.photo', [
            'memorial' => $memorial,
            'v' => $memorial->photo_v,
        ]);
    }

    public function httpResponse(Memorial $memorial): Response|RedirectResponse
    {
        if (! $memorial->has_photo || ! is_string($memorial->photo_path) || $memorial->photo_path === '') {
            abort(404, '还没有照片。');
        }

        $diskName = MemorialSettings::photoDisk();
        $disk = Storage::disk($diskName);

        if (! $disk->exists($memorial->photo_path)) {
            abort(404, '照片文件不存在。');
        }

        if ($diskName !== 'public') {
            $target = $this->url($memorial) ?? $disk->url($memorial->photo_path);

            return redirect()->away($target);
        }

        $extension = strtolower(pathinfo($memorial->photo_path, PATHINFO_EXTENSION));
        $mime = match ($extension) {
            'jpg', 'jpeg' => 'image/jpeg',
            'png' => 'image/png',
            'webp' => 'image/webp',
            default => 'application/octet-stream',
        };

        return response($disk->get($memorial->photo_path), 200, [
            'Content-Type' => $mime,
            'Cache-Control' => 'public, max-age=31536000, immutable',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
