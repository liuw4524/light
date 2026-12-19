<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\AccountToken;
use App\Models\Memorial;
use App\Models\Tribute;
use App\Services\MemorialAttacher;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesMemorials;
use Tests\TestCase;

class AccountTest extends TestCase
{
    use CreatesMemorials;
    use RefreshDatabase;

    public function test_sim_identities_are_acceptance_only_and_named_in_chinese(): void
    {
        $response = $this->getJson('/api/auth/sim');

        $response->assertOk();
        $response->assertJsonPath('identities.0.identity', 'lincheng');
        $response->assertJsonPath('identities.0.display_name', '林澄');
        $response->assertJsonPath('identities.1.identity', 'zhouwan');
        $response->assertJsonPath('identities.1.display_name', '周晚');
        $notice = $response->json('notice');
        $this->assertIsString($notice);
        $this->assertStringContainsString('验收', $notice);
        $this->assertStringContainsString('微信', $notice);
        $this->assertSame(0, Account::query()->count());
    }

    public function test_unknown_identity_stays_logged_out_and_does_not_touch_memorials(): void
    {
        $created = $this->createMemorial();

        $response = $this->postJson('/api/auth/sim', [
            'identity' => 'someone-else',
            'memorials' => [
                ['id' => $created['id'], 'edit_key' => $created['edit_key']],
            ],
        ]);

        $response->assertStatus(422);
        $response->assertJsonPath('message', '没有这个验收身份，仍保持未登录。');
        $this->assertSame(0, Account::query()->count());
        $this->assertSame(0, AccountToken::query()->count());
        $this->assertNull(Memorial::query()->findOrFail($created['id'])->account_id);
    }

    public function test_same_identity_is_one_account_and_another_identity_is_not(): void
    {
        $first = $this->login('lincheng');
        $second = $this->login('lincheng');
        $other = $this->login('zhouwan');

        $this->assertSame($first['account']['id'], $second['account']['id']);
        $this->assertSame('林澄', $first['account']['display_name']);
        $this->assertNotSame($first['token'], $second['token']);
        $this->assertNotSame($first['account']['id'], $other['account']['id']);
        $this->assertSame('周晚', $other['account']['display_name']);

        $this->withToken($first['token'])->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('account.display_name', '林澄');
        $this->withToken($second['token'])->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('account.identity', 'lincheng');
    }

    public function test_login_merges_device_memorials_and_keeps_edit_key_working(): void
    {
        $created = $this->createMemorial();
        $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'candle',
            'visitor_id' => 'visitor-a1',
        ])->assertCreated();
        $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'flower',
            'visitor_id' => 'visitor-a1',
        ])->assertCreated();
        $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'message',
            'author' => '林澄',
            'text' => '豆豆还在。',
            'visitor_id' => 'visitor-a1',
        ])->assertCreated();

        $before = $this->snapshot($created['id']);
        $login = $this->login('lincheng', [[
            'id' => $created['id'],
            'edit_key' => $created['edit_key'],
        ]]);

        $this->assertSame([$created['id']], $login['merge']['attached']);
        $this->assertSame([], $login['merge']['rejected']);
        $this->assertSame($created['id'], $login['memorials'][0]['id']);
        $this->assertArrayNotHasKey('edit_key', $login['memorials'][0]);

        $after = $this->snapshot($created['id']);
        $this->assertSame($before['pet_name'], $after['pet_name']);
        $this->assertSame($before['message'], $after['message']);
        $this->assertSame($before['candles'], $after['candles']);
        $this->assertSame($before['flowers'], $after['flowers']);
        $this->assertSame($before['edit_key_hash'], $after['edit_key_hash']);
        $this->assertSame(1, $after['candles']);
        $this->assertSame(1, $after['flowers']);
        $this->assertSame('豆豆还在。', Tribute::query()->where('kind', 'message')->value('text'));
        $this->assertSame($login['account']['id'], $after['account_id']);

        $this->patchJson('/api/memorials/'.$created['id'], [
            'message' => '密钥还在。',
        ], [
            'X-Edit-Key' => $created['edit_key'],
        ])->assertOk()->assertJsonPath('message', '密钥还在。');

        $again = $this->login('lincheng', [[
            'id' => $created['id'],
            'edit_key' => $created['edit_key'],
        ]]);
        $this->assertSame([$created['id']], $again['merge']['already']);
        $this->assertSame([], $again['merge']['attached']);
        $this->assertSame(1, Memorial::query()->where('account_id', $login['account']['id'])->count());
    }

    public function test_wrong_key_does_not_merge_while_login_still_succeeds(): void
    {
        $kept = $this->createMemorial(['pet_name' => '豆豆']);
        $moved = $this->createMemorial(['pet_name' => '年糕']);

        $login = $this->login('lincheng', [
            ['id' => $kept['id'], 'edit_key' => 'not-the-key'],
            ['id' => $moved['id'], 'edit_key' => $moved['edit_key']],
        ]);

        $this->assertSame('林澄', $login['account']['display_name']);
        $this->assertSame([$moved['id']], $login['merge']['attached']);
        $this->assertSame(MemorialAttacher::WRONG_KEY, $login['merge']['rejected'][0]['message']);
        $this->assertSame($kept['id'], $login['merge']['rejected'][0]['id']);
        $this->assertNull(Memorial::query()->findOrFail($kept['id'])->account_id);
        $this->assertSame($login['account']['id'], Memorial::query()->findOrFail($moved['id'])->account_id);
    }

    public function test_memorial_owned_by_another_account_cannot_be_taken(): void
    {
        $created = $this->createMemorial(['pet_name' => '豆豆', 'message' => '原来的话。']);
        $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'candle',
            'visitor_id' => 'visitor-b2',
        ])->assertCreated();
        $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'message',
            'text' => '不要搬走。',
            'visitor_id' => 'visitor-b2',
        ])->assertCreated();

        $owner = $this->login('lincheng', [[
            'id' => $created['id'],
            'edit_key' => $created['edit_key'],
        ]]);
        $before = $this->snapshot($created['id']);

        $thief = $this->login('zhouwan', [[
            'id' => $created['id'],
            'edit_key' => $created['edit_key'],
        ]]);

        $this->assertSame(MemorialAttacher::OTHER_ACCOUNT, $thief['merge']['rejected'][0]['message']);
        $this->assertSame([], $thief['memorials']);
        $this->assertSame($before, $this->snapshot($created['id']));
        $this->assertSame($owner['account']['id'], Memorial::query()->findOrFail($created['id'])->account_id);
        $this->assertSame('不要搬走。', Tribute::query()->where('kind', 'message')->value('text'));

        $claim = $this->withToken($thief['token'])->postJson('/api/me/memorials/claim', [
            'edit_key' => $created['edit_key'],
        ]);
        $claim->assertStatus(409);
        $claim->assertJsonPath('message', MemorialAttacher::OTHER_ACCOUNT);
        $this->assertSame($before, $this->snapshot($created['id']));

        $this->withToken($owner['token'])->getJson('/api/me/memorials')
            ->assertOk()
            ->assertJsonPath('items.0.pet_name', '豆豆');
        $this->withToken($thief['token'])->getJson('/api/me/memorials')
            ->assertOk()
            ->assertJsonPath('items', []);
    }

    public function test_claim_by_edit_key_attaches_unowned_and_rejects_a_wrong_key(): void
    {
        $created = $this->createMemorial(['pet_name' => '云朵']);
        $login = $this->login('zhouwan');

        $wrong = $this->withToken($login['token'])->postJson('/api/me/memorials/claim', [
            'edit_key' => 'still-wrong',
        ]);
        $wrong->assertStatus(422);
        $wrong->assertJsonPath('message', MemorialAttacher::WRONG_KEY);
        $this->assertNull(Memorial::query()->findOrFail($created['id'])->account_id);

        $right = $this->withToken($login['token'])->postJson('/api/me/memorials/claim', [
            'edit_key' => $created['edit_key'],
        ]);
        $right->assertOk();
        $right->assertJsonPath('message', MemorialAttacher::ATTACHED);
        $right->assertJsonPath('memorial.pet_name', '云朵');
        $this->assertArrayNotHasKey('edit_key', $right->json('memorial'));

        $again = $this->withToken($login['token'])->postJson('/api/me/memorials/claim', [
            'edit_key' => $created['edit_key'],
        ]);
        $again->assertOk();
        $again->assertJsonPath('message', MemorialAttacher::ALREADY);
        $this->assertSame(1, Memorial::query()->where('account_id', $login['account']['id'])->count());

        $this->withToken($login['token'])->getJson('/api/me/memorials')
            ->assertOk()
            ->assertJsonPath('items.0.id', $created['id']);
        $lin = $this->login('lincheng');
        $this->withToken($lin['token'])->getJson('/api/me/memorials')
            ->assertOk()
            ->assertJsonCount(0, 'items');
    }

    public function test_logged_in_create_belongs_to_the_account_and_still_returns_an_edit_key(): void
    {
        $login = $this->login('lincheng');

        $created = $this->withToken($login['token'])->postJson('/api/memorials', $this->memorialPayload([
            'pet_name' => '年糕',
            'account_id' => 999,
        ]));
        $created->assertCreated();
        $created->assertJsonPath('pet_name', '年糕');
        $this->assertIsString($created->json('edit_key'));
        $this->assertGreaterThanOrEqual(40, strlen((string) $created->json('edit_key')));

        $row = Memorial::query()->findOrFail($created->json('id'));
        $this->assertSame($login['account']['id'], $row->account_id);

        $anonymous = $this->flushHeaders()->postJson('/api/memorials', $this->memorialPayload([
            'pet_name' => '路人',
            'account_id' => $login['account']['id'],
        ]));
        $anonymous->assertCreated();
        $this->assertNull(Memorial::query()->findOrFail($anonymous->json('id'))->account_id);

        $this->patchJson('/api/memorials/'.$created->json('id'), [
            'message' => '密钥仍能改。',
        ], [
            'X-Edit-Key' => $created->json('edit_key'),
        ])->assertOk()->assertJsonPath('message', '密钥仍能改。');

        $detail = $this->getJson('/api/memorials/'.$created->json('id'));
        $detail->assertOk();
        $this->assertArrayNotHasKey('account_id', $detail->json());
        $this->assertArrayNotHasKey('edit_key', $detail->json());
    }

    public function test_logout_drops_the_token_and_leaves_memorials_and_tributes(): void
    {
        $created = $this->createMemorial();
        $login = $this->login('lincheng', [[
            'id' => $created['id'],
            'edit_key' => $created['edit_key'],
        ]]);
        $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'message',
            'text' => '退出也不删。',
            'visitor_id' => 'visitor-c3',
        ])->assertCreated();

        $this->withToken($login['token'])->postJson('/api/auth/logout')
            ->assertOk()
            ->assertJsonPath('message', '已退出。');

        $this->withToken($login['token'])->getJson('/api/auth/me')->assertStatus(401);
        $this->assertNotNull(Memorial::query()->find($created['id']));
        $this->assertSame($login['account']['id'], Memorial::query()->findOrFail($created['id'])->account_id);
        $this->assertSame('退出也不删。', Tribute::query()->where('kind', 'message')->value('text'));
    }

    public function test_missing_or_bad_token_does_not_create_or_list(): void
    {
        $this->getJson('/api/me/memorials')->assertStatus(401)->assertJsonPath('message', '请先用验收身份登录。');
        $this->postJson('/api/me/memorials/claim', [
            'edit_key' => 'anything-at-all',
        ])->assertStatus(401);

        $this->withToken('not-a-real-token')->postJson('/api/memorials', $this->memorialPayload())
            ->assertStatus(401)
            ->assertJsonPath('message', '登录已失效，请重新用验收身份进入。');
        $this->assertSame(0, Memorial::query()->count());

        $this->postJson('/api/auth/wechat', ['code' => 'wx'])->assertNotFound();
    }

    public function test_empty_claim_key_is_rejected_in_chinese(): void
    {
        $login = $this->login('lincheng');

        $this->withToken($login['token'])->postJson('/api/me/memorials/claim', [
            'edit_key' => '',
        ])->assertStatus(422)->assertJsonPath('message', '请填写编辑密钥。');
    }

    /**
     * @param  list<array{id: int, edit_key: string}>  $memorials
     * @return array<string, mixed>
     */
    private function login(string $identity, array $memorials = []): array
    {
        $response = $this->postJson('/api/auth/sim', [
            'identity' => $identity,
            'memorials' => $memorials,
        ]);
        $response->assertOk();

        /** @var array<string, mixed> $json */
        $json = $response->json();

        return $json;
    }

    /**
     * @return array<string, mixed>
     */
    private function snapshot(int $id): array
    {
        $row = Memorial::query()->findOrFail($id);

        return [
            'pet_name' => $row->pet_name,
            'species' => $row->species,
            'message' => $row->message,
            'candles' => $row->candles,
            'flowers' => $row->flowers,
            'edit_key_hash' => $row->edit_key_hash,
            'eternal' => $row->eternal,
            'account_id' => $row->account_id,
            'tributes' => Tribute::query()->where('memorial_id', $id)->orderBy('id')->get(['kind', 'text'])->toArray(),
        ];
    }
}
