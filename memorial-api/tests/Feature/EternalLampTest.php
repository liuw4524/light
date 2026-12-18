<?php

namespace Tests\Feature;

use App\Models\Memorial;
use App\Models\Tribute;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\Concerns\CreatesMemorials;
use Tests\TestCase;

class EternalLampTest extends TestCase
{
    use CreatesMemorials;
    use RefreshDatabase;

    public function test_acceptance_switch_lights_only_the_named_memorial(): void
    {
        $target = $this->createMemorial(['pet_name' => '年糕']);
        $other = $this->createMemorial(['pet_name' => '团子']);

        $this->postJson('/api/memorials/'.$target['id'].'/tributes', [
            'kind' => 'candle',
            'visitor_id' => 'eternal-visitor',
        ])->assertCreated();
        $this->postJson('/api/memorials/'.$target['id'].'/tributes', [
            'kind' => 'flower',
            'visitor_id' => 'eternal-visitor-flower',
        ])->assertCreated();
        $this->postJson('/api/memorials/'.$target['id'].'/tributes', [
            'kind' => 'message',
            'text' => '一直亮着就好',
            'author' => '验收的人',
            'visitor_id' => 'eternal-visitor-message',
        ])->assertCreated();

        $tributes = Tribute::query()->count();

        $this->artisan('memorial:eternal', ['memorial' => (string) $target['id']])
            ->expectsOutputToContain('已为「年糕」开启长明灯')
            ->assertSuccessful();

        $lit = Memorial::query()->findOrFail($target['id']);
        $untouched = Memorial::query()->findOrFail($other['id']);

        $this->assertTrue($lit->eternal);
        $this->assertFalse($untouched->eternal);
        $this->assertSame(1, $lit->candles);
        $this->assertSame(1, $lit->flowers);
        $this->assertSame(0, $untouched->candles);
        $this->assertSame($tributes, Tribute::query()->count());
        $this->assertDatabaseHas('tributes', [
            'memorial_id' => $target['id'],
            'text' => '一直亮着就好',
        ]);

        $this->getJson('/api/memorials/'.$target['id'])
            ->assertOk()
            ->assertJsonPath('eternal', true)
            ->assertJsonPath('candles', 1)
            ->assertJsonPath('flowers', 1);

        $this->getJson('/api/memorials/'.$other['id'])
            ->assertOk()
            ->assertJsonPath('eternal', false);

        $wall = $this->getJson('/api/wall?floor=1')->assertOk()->json('items');
        $this->assertIsArray($wall);
        $byId = collect($wall)->keyBy('id');
        $this->assertTrue($byId[$target['id']]['eternal']);
        $this->assertFalse($byId[$other['id']]['eternal']);
        $this->assertSame(1, $byId[$target['id']]['candles']);
    }

    public function test_repeating_the_switch_stays_lit_without_stacking_or_rewriting(): void
    {
        $created = $this->createMemorial(['pet_name' => '豆豆']);
        $this->artisan('memorial:eternal', ['memorial' => (string) $created['id']])->assertSuccessful();

        $row = Memorial::query()->findOrFail($created['id']);
        $updatedAt = $row->updated_at;
        $this->assertNotNull($updatedAt);

        $this->travel(3)->hours();

        $this->artisan('memorial:eternal', ['memorial' => (string) $created['id']])
            ->expectsOutputToContain('已经亮着，仍保持常亮')
            ->assertSuccessful();

        $again = Memorial::query()->findOrFail($created['id']);
        $this->assertTrue($again->eternal);
        $this->assertSame(0, $again->candles);
        $this->assertSame(0, $again->flowers);
        $this->assertTrue($again->updated_at?->eq($updatedAt));
        $this->assertSame(1, Memorial::query()->where('eternal', true)->count());
        $this->assertSame(1, Memorial::query()->count());
    }

    public function test_missing_memorial_lights_nothing(): void
    {
        $kept = $this->createMemorial(['pet_name' => '阿咪']);

        foreach (['999999', '0', '不是编号', '-3'] as $raw) {
            $this->artisan('memorial:eternal', ['memorial' => $raw])
                ->expectsOutputToContain('没有找到这只纪念，没有开启任何长明灯。')
                ->assertFailed();
        }

        $this->assertFalse(Memorial::query()->findOrFail($kept['id'])->eternal);
        $this->assertSame(0, Memorial::query()->where('eternal', true)->count());
        $this->assertSame(1, Memorial::query()->count());
    }

    public function test_eternal_has_no_expiry_and_is_not_a_visitor_route(): void
    {
        $this->assertTrue(Schema::hasColumn('memorials', 'eternal'));
        $this->assertFalse(Schema::hasColumn('memorials', 'eternal_expires_at'));
        $this->assertFalse(Schema::hasColumn('memorials', 'eternal_until'));

        $created = $this->createMemorial();

        $this->patchJson('/api/memorials/'.$created['id'], [
            'edit_key' => $created['edit_key'],
            'eternal' => true,
            'candles' => 9,
        ])->assertOk()->assertJsonPath('eternal', false)->assertJsonPath('candles', 0);

        $this->assertFalse(Memorial::query()->findOrFail($created['id'])->eternal);
        $this->assertSame(0, Memorial::query()->findOrFail($created['id'])->candles);
        $this->assertSame(0, Tribute::query()->count());

        $this->postJson('/api/shop/eternal', ['memorial_id' => $created['id']])->assertNotFound();
        $this->postJson('/api/memorials/'.$created['id'].'/eternal', [])->assertNotFound();
        $this->postJson('/api/acceptance/eternal', ['memorial_id' => $created['id']])->assertNotFound();
        $this->assertFalse(Memorial::query()->findOrFail($created['id'])->eternal);

        $this->artisan('memorial:eternal', ['memorial' => (string) $created['id']])->assertSuccessful();

        $this->patchJson('/api/memorials/'.$created['id'], [
            'edit_key' => $created['edit_key'],
            'eternal' => false,
        ])->assertOk()->assertJsonPath('eternal', true);

        $this->travel(5)->years();

        $row = Memorial::query()->findOrFail($created['id']);
        $this->assertTrue($row->eternal);
        $this->assertArrayNotHasKey('eternal_expires_at', $row->getAttributes());
        $this->assertSame(0, $row->candles);
        $this->assertSame(0, Tribute::query()->count());
    }
}
