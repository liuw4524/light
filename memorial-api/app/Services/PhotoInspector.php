<?php

namespace App\Services;

use App\Support\MemorialSettings;
use finfo;

/**
 * 只接受 jpeg / png / webp，且解码后不超过 5MB。
 */
final class PhotoInspector
{
    private const ALLOWED = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    public function fromBase64(string $input): PhotoBinary
    {
        $payload = trim($input);
        if (preg_match('#^data:[-\w.+/]+;base64,#i', $payload) === 1) {
            $comma = strpos($payload, ',');
            $payload = $comma === false ? '' : substr($payload, $comma + 1);
        }

        $payload = preg_replace('/\s+/', '', $payload) ?? '';
        $bytes = base64_decode($payload, true);
        if ($bytes === false) {
            throw new InvalidPhotoException('照片内容无法识别，请上传 jpeg、png 或 webp。');
        }

        return $this->fromBytes($bytes);
    }

    public function fromBytes(string $bytes): PhotoBinary
    {
        if ($bytes === '') {
            throw new InvalidPhotoException('照片内容无法识别，请上传 jpeg、png 或 webp。');
        }

        if (strlen($bytes) > MemorialSettings::photoMaxBytes()) {
            throw new InvalidPhotoException('照片不能超过 5MB。');
        }

        $mime = (new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
        $extension = is_string($mime) ? (self::ALLOWED[$mime] ?? null) : null;
        if ($extension === null) {
            throw new InvalidPhotoException('照片只支持 jpeg、png 或 webp。');
        }

        return new PhotoBinary($bytes, $mime, $extension);
    }
}
