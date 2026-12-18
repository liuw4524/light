<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\MemorialPayload;
use App\Http\Requests\StoreMemorialRequest;
use App\Http\Requests\UpdateMemorialRequest;
use App\Models\Account;
use App\Models\Memorial;
use App\Services\EditKeyGuard;
use App\Services\InvalidPhotoException;
use App\Services\MemorialCreator;
use App\Services\MemorialPhotoStore;
use App\Services\PhotoInspector;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MemorialController extends Controller
{
    public function store(
        StoreMemorialRequest $request,
        MemorialCreator $creator,
        MemorialPayload $payload,
    ): JsonResponse {
        $account = $request->attributes->get('account');

        try {
            $created = $creator->create(
                $request->validated(),
                $account instanceof Account ? $account : null,
            );
        } catch (InvalidPhotoException $exception) {
            return response()->json([
                'message' => $exception->getMessage(),
            ], 422);
        }

        return response()->json(
            $payload->detail($created['memorial'], $created['edit_key']),
            201,
        );
    }

    public function show(Memorial $memorial, MemorialPayload $payload): JsonResponse
    {
        return response()->json($payload->detail($memorial));
    }

    public function update(
        UpdateMemorialRequest $request,
        Memorial $memorial,
        EditKeyGuard $guard,
        MemorialPayload $payload,
        PhotoInspector $inspector,
        MemorialPhotoStore $photos,
    ): JsonResponse {
        if ($denied = $guard->deny($request, $memorial)) {
            return $denied;
        }

        $encoded = $request->validated('photo_base64');
        $binary = null;
        if (is_string($encoded) && $encoded !== '') {
            try {
                $binary = $inspector->fromBase64($encoded);
            } catch (InvalidPhotoException $exception) {
                return response()->json([
                    'message' => $exception->getMessage(),
                ], 422);
            }
        }

        $memorial->fill($request->safe()->only([
            'pet_name',
            'species',
            'born',
            'passed',
            'message',
            'sex',
            'owner_name',
            'cc',
        ]));
        $memorial->save();

        if ($binary !== null) {
            $photos->store($memorial, $binary->bytes, $binary->extension);
        }

        $fresh = $memorial->fresh('floor');

        return response()->json($payload->detail($fresh ?? $memorial));
    }

    public function destroy(
        Request $request,
        Memorial $memorial,
        EditKeyGuard $guard,
        MemorialPhotoStore $photos,
    ): JsonResponse {
        if ($denied = $guard->deny($request, $memorial)) {
            return $denied;
        }

        $memorial->tributes()->delete();
        $photos->delete($memorial);
        $memorial->delete();

        return response()->json([
            'message' => '已删除这份纪念。',
        ]);
    }
}
