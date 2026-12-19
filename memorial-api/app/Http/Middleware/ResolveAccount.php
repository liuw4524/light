<?php

namespace App\Http\Middleware;

use App\Models\AccountToken;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * 验收登录态放在 Authorization: Bearer。没有令牌时按 optional 放行；令牌对不上则拒绝，避免把请求当成匿名写进去。
 */
class ResolveAccount
{
    public function handle(Request $request, Closure $next, string $mode = 'optional'): Response
    {
        $plain = $request->bearerToken();
        if (! is_string($plain) || $plain === '') {
            if ($mode === 'required') {
                return response()->json([
                    'message' => '请先用验收身份登录。',
                ], 401);
            }

            return $next($request);
        }

        $row = AccountToken::query()->where('token_hash', hash('sha256', $plain))->first();
        $account = $row?->account;
        if ($row === null || $account === null) {
            return response()->json([
                'message' => '登录已失效，请重新用验收身份进入。',
            ], 401);
        }

        $request->attributes->set('account', $account);
        $request->attributes->set('account_token', $row);

        return $next($request);
    }
}
