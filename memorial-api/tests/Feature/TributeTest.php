<?php

namespace Tests\Feature;

use App\Models\Memorial;
use App\Models\Tribute;
use App\Services\TributeRateLimiter;
use App\Services\WarmNickname;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;
use Tests\Concerns\CreatesMemorials;
use Tests\TestCase;

class TributeTest extends TestCase
{
    use CreatesMemorials;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
    }

    public function test_candle_and_flower_counts_persist_and_share_one_total(): void
    {
        $created = $this->createMemorial(['species' => '猫']);

        $candle = $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'candle',
            'visitor_id' => 'visitor-candle-01',
        ]);
        $candle->assertCreated();
        $candle->assertJsonPath('candles', 1);
        $candle->assertJsonPath('flowers', 0);
        $candle->assertJsonPath('tribute.kind', 'candle');
        $this->assertContains($candle->json('tribute.author'), WarmNickname::pool('猫'));

        $again = $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'candle',
            'author' => '  小林  ',
            'visitor_id' => 'visitor-candle-02',
        ]);
        $again->assertCreated();
        $again->assertJsonPath('candles', 2);
        $again->assertJsonPath('tribute.author', '小林');
        $again->assertJsonPath('tribute.text', null);

        $flower = $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'flower',
            'visitor_id' => 'visitor-flower-01',
        ]);
        $flower->assertCreated();
        $flower->assertJsonPath('candles', 2);
        $flower->assertJsonPath('flowers', 1);

        $this->assertDatabaseHas('memorials', [
            'id' => $created['id'],
            'candles' => 2,
            'flowers' => 1,
        ]);

        $this->getJson('/api/memorials/'.$created['id'])
            ->assertOk()
            ->assertJsonPath('candles', 2)
            ->assertJsonPath('flowers', 1);

        $this->getJson('/api/wall?floor=1')
            ->assertOk()
            ->assertJsonPath('items.0.candles', 2)
            ->assertJsonPath('items.0.flowers', 1);
    }

    public function test_messages_are_required_trimmed_limited_and_newest_first(): void
    {
        $created = $this->createMemorial();
        $visitor = 'visitor-message-01';

        $blank = $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'message',
            'text' => '   ',
            'visitor_id' => $visitor,
        ]);
        $blank->assertStatus(422);
        $blank->assertJsonPath('message', '请写下想说的话。');
        $this->assertStringNotContainsString('validation.', $blank->getContent());
        $this->assertSame(0, Tribute::query()->count());
        $this->assertSame(0, Memorial::query()->findOrFail($created['id'])->candles);

        $tooLong = $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'message',
            'text' => str_repeat('想', 201),
            'visitor_id' => $visitor,
        ]);
        $tooLong->assertStatus(422);
        $tooLong->assertJsonPath('message', '留言不能超过 200 个字。');

        $first = $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'message',
            'text' => '  第一句思念  ',
            'author' => '',
            'visitor_id' => $visitor,
        ]);
        $first->assertCreated();
        $first->assertJsonPath('tribute.text', '第一句思念');
        $this->assertContains($first->json('tribute.author'), WarmNickname::pool('猫'));

        $second = $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'message',
            'text' => '第二句，更新的',
            'author' => '远方的人',
            'visitor_id' => 'visitor-message-02',
        ]);
        $second->assertCreated();

        $list = $this->getJson('/api/memorials/'.$created['id'].'/tributes');
        $list->assertOk();
        $list->assertJsonPath('items.0.text', '第二句，更新的');
        $list->assertJsonPath('items.0.author', '远方的人');
        $list->assertJsonPath('items.1.text', '第一句思念');
        $list->assertJsonCount(2, 'items');

        $this->assertSame(0, Memorial::query()->findOrFail($created['id'])->candles);
        $this->assertFalse(Schema::hasColumn('tributes', 'expires_at'));
        $this->assertFalse(Schema::hasColumn('tributes', 'deleted_at'));
    }

    public function test_empty_author_uses_a_warm_chinese_nickname(): void
    {
        $this->assertContains('路过的朋友', WarmNickname::pool('猫'));
        $this->assertContains('一只小猫的朋友', WarmNickname::pool('猫'));
        $this->assertContains('一只小狗的朋友', WarmNickname::pool('狗'));

        $cat = $this->createMemorial(['pet_name' => '咪咪', 'species' => '猫']);
        $response = $this->postJson('/api/memorials/'.$cat['id'].'/tributes', [
            'kind' => 'candle',
            'author' => '   ',
            'visitor_id' => 'visitor-nick-0001',
        ]);
        $response->assertCreated();
        $author = $response->json('tribute.author');
        $this->assertIsString($author);
        $this->assertContains($author, WarmNickname::pool('猫'));
        $this->assertMatchesRegularExpression('/\p{Han}/u', $author);
        $this->assertLessThanOrEqual(20, mb_strlen($author));
    }

    public function test_rapid_repeats_are_blocked_without_changing_counts(): void
    {
        config([
            'memorial.tribute_rate_max' => 2,
            'memorial.tribute_rate_seconds' => 60,
        ]);
        Cache::flush();

        $created = $this->createMemorial();
        $visitor = 'visitor-rate-limit1';

        $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'candle',
            'visitor_id' => $visitor,
        ])->assertCreated()->assertJsonPath('candles', 1);

        $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'flower',
            'visitor_id' => $visitor,
        ])->assertCreated()->assertJsonPath('flowers', 1);

        $blocked = $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'message',
            'text' => '不该写进去',
            'visitor_id' => $visitor,
        ]);
        $blocked->assertStatus(429);
        $blocked->assertJsonPath('message', TributeRateLimiter::MESSAGE);
        $this->assertStringNotContainsString('Too Many', $blocked->getContent());
        $this->assertStringNotContainsString('Exception', $blocked->getContent());

        $row = Memorial::query()->findOrFail($created['id']);
        $this->assertSame(1, $row->candles);
        $this->assertSame(1, $row->flowers);
        $this->assertSame(2, Tribute::query()->count());
        $this->assertDatabaseMissing('tributes', ['text' => '不该写进去']);

        $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'candle',
            'visitor_id' => 'visitor-rate-other1',
        ])->assertCreated()->assertJsonPath('candles', 2);
    }

    public function test_unknown_kind_is_chinese_and_owner_delete_removes_tributes(): void
    {
        $created = $this->createMemorial();

        $unknown = $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'gift',
            'visitor_id' => 'visitor-kind-0001',
        ]);
        $unknown->assertStatus(422);
        $unknown->assertJsonPath('message', '请选择点烛、献花或留言。');

        $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'message',
            'text' => '先留下',
            'visitor_id' => 'visitor-kind-0002',
        ])->assertCreated();

        $this->deleteJson('/api/memorials/'.$created['id'], [], [
            'X-Edit-Key' => $created['edit_key'],
        ])->assertOk();

        $this->assertDatabaseMissing('memorials', ['id' => $created['id']]);
        $this->assertSame(0, Tribute::query()->where('memorial_id', $created['id'])->count());
    }
}
