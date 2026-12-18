<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\MemorialPayload;
use App\Http\Requests\ClaimMemorialRequest;
use App\Models\Account;
use App\Models\Memorial;
use App\Services\MemorialAttacher;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AccountMemorialController extends Controller
{
    public function index(Request $request, MemorialPayload $payload): JsonResponse
    {
        $account = $this->account($request);
        if ($account instanceof JsonResponse) {
            return $account;
        }

        $items = $account->memorials()
            ->with('floor')
            ->orderByDesc('id')
            ->get()
            ->map(fn (Memorial $memorial) => $payload->accountItem($memorial))
            ->values()
            ->all();

        return response()->json([
            'items' => $items,
        ]);
    }

    public function claim(
        ClaimMemorialRequest $request,
        MemorialAttacher $attacher,
        MemorialPayload $payload,
    ): JsonResponse {
        $account = $this->account($request);
        if ($account instanceof JsonResponse) {
            return $account;
        }

        $result = $attacher->claimByKey($account, (string) $request->validated('edit_key'));
        if (! $result['ok']) {
            return response()->json([
                'message' => $result['message'],
            ], $result['status']);
        }

        return response()->json([
            'message' => $result['message'],
            'memorial' => $payload->accountItem($result['memorial']),
        ]);
    }

    private function account(Request $request): Account|JsonResponse
    {
        $account = $request->attributes->get('account');
        if ($account instanceof Account) {
            return $account;
        }

        return response()->json([
            'message' => '请先用验收身份登录。',
        ], 401);
    }
}
