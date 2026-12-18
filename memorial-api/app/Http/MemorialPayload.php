<?php

namespace App\Http;

use App\Models\Memorial;
use App\Services\MemorialPhotoStore;

final class MemorialPayload
{
    public function __construct(private readonly MemorialPhotoStore $photos) {}

    /**
     * 详情与创建响应。edit_key 只在创建时传入。
     *
     * @return array<string, mixed>
     */
    public function detail(Memorial $memorial, ?string $editKey = null): array
    {
        $memorial->loadMissing('floor');

        $data = [
            'id' => $memorial->id,
            'floor' => $memorial->floor?->number,
            'niche' => $memorial->niche,
            'pet_name' => $memorial->pet_name,
            'species' => $memorial->species,
            'born' => $memorial->born,
            'passed' => $memorial->passed,
            'message' => $memorial->message,
            'sex' => $memorial->sex,
            'owner_name' => $memorial->owner_name,
            'candles' => $memorial->candles,
            'flowers' => $memorial->flowers,
            'has_photo' => $memorial->has_photo,
            'photo_url' => $this->photos->url($memorial),
            'photo_v' => $memorial->photo_v,
            'eternal' => $memorial->eternal,
            'handle' => $memorial->handle,
            'cc' => $memorial->cc,
        ];

        if ($editKey !== null) {
            $data['edit_key'] = $editKey;
        }

        return $data;
    }

    /**
     * 按层墙列表用的轻量字段，不含留言正文和编辑密钥。
     *
     * @return array<string, mixed>
     */
    public function wallItem(Memorial $memorial): array
    {
        return [
            'id' => $memorial->id,
            'niche' => $memorial->niche,
            'pet_name' => $memorial->pet_name,
            'species' => $memorial->species,
            'has_photo' => $memorial->has_photo,
            'photo_url' => $this->photos->url($memorial),
            'candles' => $memorial->candles,
            'flowers' => $memorial->flowers,
            'handle' => $memorial->handle,
            'eternal' => $memorial->eternal,
        ];
    }

    /**
     * 账号下的「我的纪念」。不含编辑密钥，也不含祭奠正文。
     *
     * @return array<string, mixed>
     */
    public function accountItem(Memorial $memorial): array
    {
        $memorial->loadMissing('floor');

        return [
            'id' => $memorial->id,
            'handle' => $memorial->handle,
            'pet_name' => $memorial->pet_name,
            'species' => $memorial->species,
            'floor' => $memorial->floor?->number ?? 1,
            'niche' => $memorial->niche,
        ];
    }
}
