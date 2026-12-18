<?php

namespace App\Services;

use App\Models\Account;
use App\Models\Memorial;
use Illuminate\Support\Facades\DB;

final class MemorialCreator
{
    public function __construct(
        private readonly FloorAllocator $floors,
        private readonly HandleGenerator $handles,
        private readonly PhotoInspector $inspector,
        private readonly MemorialPhotoStore $photos,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     * @return array{memorial: Memorial, edit_key: string}
     */
    public function create(array $input, ?Account $account = null): array
    {
        $binary = null;
        $encoded = $input['photo_base64'] ?? null;
        if (is_string($encoded) && $encoded !== '') {
            $binary = $this->inspector->fromBase64($encoded);
        }

        $editKey = EditKey::generate();

        $memorial = DB::transaction(function () use ($input, $editKey, $binary, $account): Memorial {
            [$floor, $niche] = $this->floors->allocate();

            $memorial = new Memorial;
            $memorial->forceFill([
                'floor_id' => $floor->id,
                'niche' => $niche,
                'handle' => $this->handles->make((string) $input['pet_name']),
                'pet_name' => $input['pet_name'],
                'species' => $input['species'],
                'born' => $input['born'] ?? null,
                'passed' => $input['passed'] ?? null,
                'message' => $input['message'] ?? null,
                'sex' => $input['sex'] ?? null,
                'owner_name' => $input['owner_name'] ?? null,
                'cc' => $input['cc'] ?? null,
                'edit_key_hash' => EditKey::hash($editKey),
                'candles' => 0,
                'flowers' => 0,
                'has_photo' => false,
                'photo_v' => 0,
                'eternal' => false,
                'account_id' => $account?->id,
            ]);
            $memorial->save();

            if ($binary !== null) {
                $this->photos->store($memorial, $binary->bytes, $binary->extension);
            }

            $fresh = $memorial->fresh('floor');
            if ($fresh === null) {
                throw new \RuntimeException('纪念写入后无法读回。');
            }

            return $fresh;
        });

        return [
            'memorial' => $memorial,
            'edit_key' => $editKey,
        ];
    }
}
