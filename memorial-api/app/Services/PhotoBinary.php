<?php

namespace App\Services;

final class PhotoBinary
{
    public function __construct(
        public readonly string $bytes,
        public readonly string $mime,
        public readonly string $extension,
    ) {}
}
