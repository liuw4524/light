<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\MemorialPayload;
use App\Models\Floor;
use App\Models\Memorial;
use App\Support\MemorialSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WallController extends Controller
{
    public function index(Request $request, MemorialPayload $payload): JsonResponse
    {
        $floorNumber = filter_var($request->query('floor'), FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1],
        ]);

        if ($floorNumber === false) {
            return response()->json([
                'message' => '请指定有效的楼层。',
            ], 422);
        }

        $floor = Floor::query()->where('number', $floorNumber)->first();
        $items = [];

        if ($floor !== null) {
            $memorials = Memorial::query()
                ->select([
                    'id',
                    'floor_id',
                    'niche',
                    'pet_name',
                    'species',
                    'has_photo',
                    'photo_path',
                    'photo_v',
                    'candles',
                    'flowers',
                    'handle',
                    'eternal',
                ])
                ->where('floor_id', $floor->id)
                ->orderBy('niche')
                ->get();

            foreach ($memorials as $memorial) {
                $items[] = $payload->wallItem($memorial);
            }
        }

        return response()->json([
            'floor' => $floorNumber,
            'capacity' => MemorialSettings::floorCapacity(),
            'items' => $items,
        ]);
    }
}
