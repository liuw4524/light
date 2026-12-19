<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Floor;
use App\Support\MemorialSettings;
use Illuminate\Http\JsonResponse;

class FloorController extends Controller
{
    public function index(): JsonResponse
    {
        $existing = Floor::query()
            ->orderBy('number')
            ->pluck('number')
            ->map(fn ($number): int => (int) $number)
            ->all();

        $numbers = [1];
        foreach ($existing as $number) {
            if ($number === 2 && ! in_array(2, $numbers, true)) {
                $numbers[] = 2;
            }
        }

        $floors = [];
        foreach ($numbers as $number) {
            $floors[] = [
                'number' => $number,
                'theme' => $number === 2 ? '温暖炉边' : '夜间庭院',
            ];
        }

        return response()->json([
            'floors' => $floors,
            'capacity' => MemorialSettings::floorCapacity(),
        ]);
    }
}
