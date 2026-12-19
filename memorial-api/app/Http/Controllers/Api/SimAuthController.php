<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\MemorialPayload;
use App\Http\Requests\SimLoginRequest;
use App\Models\Account;
use App\Models\AccountToken;
use App\Models\Memorial;
use App\Services\MemorialAttacher;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class SimAuthController extends Controller
{
    public function identities(): JsonResponse
    {
        return response()->json([
            'notice' => '验收用模拟身份，没有接通微信。',
            'identities' => $this->identityPayload(),
        ]);
    }

    public function login(
        SimLoginRequest $request,
        MemorialAttacher $attacher,
        MemorialPayload $payload,
    ): JsonResponse {
        $identity = (string) $request->validated('identity');
        $names = $this->names();
        if (! array_key_exists($identity, $names)) {
            return response()->json([
                'message' => '没有这个验收身份，仍保持未登录。',
            ], 422);
        }

        $account = $this->findOrCreate($identity, $names[$identity]);
        $plain = Str::random(48);
        $account->tokens()->create([
            'token_hash' => hash('sha256', $plain),
        ]);

        /** @var list<array{id: int, edit_key: string}> $memorials */
        $memorials = $request->validated('memorials') ?? [];
        $merge = $attacher->mergeMany($account, $memorials);

        return response()->json([
            'token' => $plain,
            'account' => $this->accountPayload($account),
            'merge' => $merge,
            'memorials' => $this->listItems($account, $payload),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $account = $request->attributes->get('account');
        if (! $account instanceof Account) {
            return response()->json([
                'message' => '请先用验收身份登录。',
            ], 401);
        }

        return response()->json([
            'account' => $this->accountPayload($account),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $token = $request->attributes->get('account_token');
        if ($token instanceof AccountToken) {
            $token->delete();
        }

        return response()->json([
            'message' => '已退出。',
        ]);
    }

    /**
     * @return array<string, string>
     */
    private function names(): array
    {
        $names = config('memorial.sim_identities');
        if (! is_array($names)) {
            return [];
        }

        $clean = [];
        foreach ($names as $identity => $name) {
            if (is_string($identity) && is_string($name) && $identity !== '' && $name !== '') {
                $clean[$identity] = $name;
            }
        }

        return $clean;
    }

    /**
     * @return list<array{identity: string, display_name: string}>
     */
    private function identityPayload(): array
    {
        $items = [];
        foreach ($this->names() as $identity => $name) {
            $items[] = [
                'identity' => $identity,
                'display_name' => $name,
            ];
        }

        return $items;
    }

    /**
     * @return array{id: int, identity: string, display_name: string}
     */
    private function accountPayload(Account $account): array
    {
        return [
            'id' => $account->id,
            'identity' => $account->identity,
            'display_name' => $account->display_name,
        ];
    }

    private function findOrCreate(string $identity, string $displayName): Account
    {
        try {
            return Account::query()->firstOrCreate(
                ['identity' => $identity],
                ['display_name' => $displayName],
            );
        } catch (UniqueConstraintViolationException) {
            return Account::query()->where('identity', $identity)->firstOrFail();
        }
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function listItems(Account $account, MemorialPayload $payload): array
    {
        return $account->memorials()
            ->with('floor')
            ->orderByDesc('id')
            ->get()
            ->map(fn (Memorial $memorial) => $payload->accountItem($memorial))
            ->values()
            ->all();
    }
}
