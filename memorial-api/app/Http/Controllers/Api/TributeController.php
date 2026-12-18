<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreTributeRequest;
use App\Models\Memorial;
use App\Models\Tribute;
use App\Services\TributeRateLimiter;
use App\Services\WarmNickname;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TributeController extends Controller
{
    public function index(Request $request, Memorial $memorial): JsonResponse
    {
        $raw = filter_var($request->query('limit', 50), FILTER_VALIDATE_INT);
        $limit = is_int($raw) ? min(100, max(1, $raw)) : 50;

        $items = $memorial->tributes()
            ->orderByDesc('id')
            ->limit($limit)
            ->get()
            ->map(fn (Tribute $tribute): array => $this->item($tribute))
            ->all();

        return response()->json([
            'items' => $items,
        ]);
    }

    public function store(
        StoreTributeRequest $request,
        Memorial $memorial,
        TributeRateLimiter $limiter,
        WarmNickname $nicknames,
    ): JsonResponse {
        $visitorId = $request->validated('visitor_id');
        $visitorId = is_string($visitorId) && $visitorId !== '' ? $visitorId : null;

        if ($denied = $limiter->deny($request, $visitorId)) {
            return $denied;
        }

        $kind = (string) $request->validated('kind');
        $author = $request->validated('author');
        $author = is_string($author) && trim($author) !== ''
            ? trim($author)
            : $nicknames->make($memorial->species);

        $text = $request->validated('text');
        $text = $kind === 'message' && is_string($text) ? trim($text) : null;

        $tribute = DB::transaction(function () use ($memorial, $kind, $author, $text, $visitorId): Tribute {
            $tribute = new Tribute;
            $tribute->forceFill([
                'memorial_id' => $memorial->id,
                'kind' => $kind,
                'author' => $author,
                'text' => $text,
                'visitor_id' => $visitorId,
            ]);
            $tribute->save();

            if ($kind === 'candle') {
                $memorial->increment('candles');
            } elseif ($kind === 'flower') {
                $memorial->increment('flowers');
            }

            return $tribute;
        });

        $memorial->refresh();

        return response()->json([
            'tribute' => $this->item($tribute),
            'candles' => $memorial->candles,
            'flowers' => $memorial->flowers,
        ], 201);
    }

    /**
     * @return array<string, mixed>
     */
    private function item(Tribute $tribute): array
    {
        return [
            'id' => $tribute->id,
            'kind' => $tribute->kind,
            'author' => $tribute->author,
            'text' => $tribute->text,
            'created_at' => $tribute->created_at?->toIso8601String(),
        ];
    }
}
