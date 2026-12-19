<?php

namespace App\Services;

use App\Models\Account;
use App\Models\Memorial;

/**
 * 把还没有主人的纪念归到当前账号。已经属于别的账号时不改归属，也不动内容、蜡烛、鲜花和留言。
 */
final class MemorialAttacher
{
    public const WRONG_KEY = '编辑密钥不正确。';

    public const OTHER_ACCOUNT = '这份纪念已经属于另一个账号，不能改到当前账号。';

    public const ATTACHED = '已把这份纪念合并到当前账号。';

    public const ALREADY = '这份纪念已经在当前账号里。';

    public const NOT_FOUND = '没有找到这份纪念。';

    /**
     * @param  list<array{id: int|string, edit_key: string}>  $items
     * @return array{attached: list<int>, already: list<int>, rejected: list<array{id: int, message: string}>}
     */
    public function mergeMany(Account $account, array $items): array
    {
        $attached = [];
        $already = [];
        $rejected = [];

        foreach ($items as $item) {
            $id = (int) $item['id'];
            $memorial = Memorial::query()->find($id);
            if ($memorial === null) {
                $rejected[] = ['id' => $id, 'message' => self::NOT_FOUND];

                continue;
            }

            if (! EditKey::verify((string) $item['edit_key'], $memorial->edit_key_hash)) {
                $rejected[] = ['id' => $id, 'message' => self::WRONG_KEY];

                continue;
            }

            $result = $this->attachVerified($account, $memorial);
            if (! $result['ok']) {
                $rejected[] = ['id' => $id, 'message' => $result['message']];

                continue;
            }

            if ($result['message'] === self::ALREADY) {
                $already[] = $id;
            } else {
                $attached[] = $id;
            }
        }

        return [
            'attached' => $attached,
            'already' => $already,
            'rejected' => $rejected,
        ];
    }

    /**
     * @return array{ok: true, status: int, message: string, memorial: Memorial}|array{ok: false, status: int, message: string}
     */
    public function claimByKey(Account $account, string $editKey): array
    {
        $memorial = Memorial::query()
            ->where('edit_key_hash', EditKey::hash($editKey))
            ->first();

        if ($memorial === null) {
            return [
                'ok' => false,
                'status' => 422,
                'message' => self::WRONG_KEY,
            ];
        }

        return $this->attachVerified($account, $memorial);
    }

    /**
     * 调用前必须已经核对过编辑密钥。
     *
     * @return array{ok: true, status: int, message: string, memorial: Memorial}|array{ok: false, status: int, message: string}
     */
    private function attachVerified(Account $account, Memorial $memorial): array
    {
        if ($memorial->account_id !== null && (int) $memorial->account_id !== (int) $account->id) {
            return [
                'ok' => false,
                'status' => 409,
                'message' => self::OTHER_ACCOUNT,
            ];
        }

        if ($memorial->account_id === null) {
            Memorial::query()
                ->whereKey($memorial->id)
                ->whereNull('account_id')
                ->update(['account_id' => $account->id]);

            $fresh = $memorial->fresh('floor');
            if ($fresh === null) {
                return [
                    'ok' => false,
                    'status' => 422,
                    'message' => '这份纪念没有合并过来。',
                ];
            }

            if ((int) $fresh->account_id !== (int) $account->id) {
                return [
                    'ok' => false,
                    'status' => 409,
                    'message' => self::OTHER_ACCOUNT,
                ];
            }

            return [
                'ok' => true,
                'status' => 200,
                'message' => self::ATTACHED,
                'memorial' => $fresh,
            ];
        }

        $memorial->loadMissing('floor');

        return [
            'ok' => true,
            'status' => 200,
            'message' => self::ALREADY,
            'memorial' => $memorial,
        ];
    }
}
