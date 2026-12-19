<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StorePresenceRequest;
use App\Services\PresenceBook;
use Illuminate\Http\JsonResponse;

class PresenceController extends Controller
{
    public function store(StorePresenceRequest $request, PresenceBook $presence): JsonResponse
    {
        $visitorId = (string) $request->validated('visitor_id');

        return response()->json([
            'online' => $presence->touch($visitorId),
        ]);
    }
}
