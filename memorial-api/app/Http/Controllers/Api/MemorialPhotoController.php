<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreMemorialPhotoRequest;
use App\Models\Memorial;
use App\Services\EditKeyGuard;
use App\Services\InvalidPhotoException;
use App\Services\MemorialPhotoStore;
use App\Services\PhotoInspector;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Symfony\Component\HttpFoundation\RedirectResponse;

class MemorialPhotoController extends Controller
{
    public function store(
        StoreMemorialPhotoRequest $request,
        Memorial $memorial,
        EditKeyGuard $guard,
        PhotoInspector $inspector,
        MemorialPhotoStore $photos,
    ): JsonResponse {
        if ($denied = $guard->deny($request, $memorial)) {
            return $denied;
        }

        $file = $request->file('photo');
        if ($file === null) {
            return response()->json([
                'message' => '请选择要上传的照片。',
            ], 422);
        }

        try {
            $binary = $inspector->fromBytes($file->getContent());
        } catch (InvalidPhotoException $exception) {
            return response()->json([
                'message' => $exception->getMessage(),
            ], 422);
        }

        $photos->store($memorial, $binary->bytes, $binary->extension);
        $memorial->refresh();

        return response()->json([
            'photo_url' => $photos->url($memorial),
            'photo_v' => $memorial->photo_v,
        ]);
    }

    public function show(Memorial $memorial, MemorialPhotoStore $photos): Response|RedirectResponse
    {
        return $photos->httpResponse($memorial);
    }
}
