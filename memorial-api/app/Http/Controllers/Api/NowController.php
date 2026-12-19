<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Tribute;
use App\Services\PresenceBook;
use Illuminate\Http\JsonResponse;

class NowController extends Controller
{
    public function __invoke(PresenceBook $presence): JsonResponse
    {
        $recent = Tribute::query()
            ->where('kind', 'candle')
            ->with('memorial:id,pet_name')
            ->orderByDesc('id')
            ->limit(12)
            ->get()
            ->map(function (Tribute $tribute): array {
                return [
                    'author' => $tribute->author,
                    'pet_name' => $tribute->memorial?->pet_name ?? '一只宠物',
                    'kind' => 'candle',
                    'at' => $tribute->created_at?->toIso8601String(),
                ];
            })
            ->all();

        return response()->json([
            'online' => $presence->count(),
            'recent' => $recent,
        ]);
    }
}
