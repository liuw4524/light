<?php

namespace Tests\Feature;

use App\Models\Tribute;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\Concerns\CreatesMemorials;
use Tests\TestCase;

class PresenceNowTest extends TestCase
{
    use CreatesMemorials;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
    }

    public function test_now_starts_empty_and_does_not_invent_activity(): void
    {
        $this->getJson('/api/now')
            ->assertOk()
            ->assertExactJson([
                'online' => 0,
                'recent' => [],
            ]);
        $this->assertSame(0, Tribute::query()->count());
    }

    public function test_presence_counts_distinct_visitors_and_now_lists_real_candles(): void
    {
        $this->postJson('/api/presence', ['visitor_id' => 'visitor-aaa-01'])
            ->assertOk()
            ->assertJsonPath('online', 1);

        $this->postJson('/api/presence', ['visitor_id' => 'visitor-bbb-02'])
            ->assertOk()
            ->assertJsonPath('online', 2);

        $this->postJson('/api/presence', ['visitor_id' => 'visitor-aaa-01'])
            ->assertOk()
            ->assertJsonPath('online', 2);

        $created = $this->createMemorial(['pet_name' => '阿咪']);
        $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'candle',
            'author' => '林澄',
            'visitor_id' => 'visitor-aaa-01',
        ])->assertCreated();

        $this->postJson('/api/memorials/'.$created['id'].'/tributes', [
            'kind' => 'flower',
            'author' => '周晚',
            'visitor_id' => 'visitor-bbb-02',
        ])->assertCreated();

        $now = $this->getJson('/api/now');
        $now->assertOk();
        $now->assertJsonPath('online', 2);
        $now->assertJsonCount(1, 'recent');
        $now->assertJsonPath('recent.0.author', '林澄');
        $now->assertJsonPath('recent.0.pet_name', '阿咪');
        $now->assertJsonPath('recent.0.kind', 'candle');
        $this->assertIsString($now->json('recent.0.at'));
    }

    public function test_presence_rejects_invalid_visitor_id(): void
    {
        $this->postJson('/api/presence', [])
            ->assertStatus(422)
            ->assertJsonPath('message', '缺少访客标识。');

        $this->postJson('/api/presence', ['visitor_id' => 'bad id'])
            ->assertStatus(422)
            ->assertJsonPath('message', '访客标识无法识别。');
    }
}
