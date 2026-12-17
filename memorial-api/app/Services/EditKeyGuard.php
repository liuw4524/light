<?php

namespace App\Services;

use App\Models\Memorial;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class EditKeyGuard
{
    public function deny(Request $request, Memorial $memorial): ?JsonResponse
    {
        $key = $this->presentedKey($request);

        if ($key === null) {
            return response()->json([
                'message' => '请提供编辑密钥。',
            ], 422);
        }

        if (! EditKey::verify($key, $memorial->edit_key_hash)) {
            return response()->json([
                'message' => '编辑密钥不正确。',
            ], 403);
        }

        return null;
    }

    /**
     * 优先请求头 X-Edit-Key，否则取 JSON / 表单里的 edit_key。
     */
    public function presentedKey(Request $request): ?string
    {
        $header = $request->headers->get('X-Edit-Key');
        if (is_string($header) && $header !== '') {
            return $header;
        }

        $body = $request->input('edit_key');
        if (is_string($body) && $body !== '') {
            return $body;
        }

        return null;
    }
}
