<?php

namespace Tests\Feature;

use App\Models\Floor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\CreatesMemorials;
use Tests\TestCase;

class WallTest extends TestCase
{
    use CreatesMemorials;
    use RefreshDatabase;

    public function test_default_capacity_is_2068_and_listing_a_floor_does_not_open_it(): void
    {
        $this->assertSame(2068, config('memorial.floor_capacity'));

        $empty = $this->getJson('/api/wall?floor=1');
        $empty->assertOk();
        $empty->assertExactJson([
            'floor' => 1,
            'capacity' => 2068,
            'items' => [],
        ]);
        $this->assertDatabaseCount('floors', 0);

        $this->getJson('/api/wall?floor=5')
            ->assertOk()
            ->assertJsonPath('floor', 5)
            ->assertJsonPath('items', [])
            ->assertJsonPath('capacity', 2068);
        $this->assertDatabaseCount('floors', 0);

        $this->getJson('/api/wall')->assertStatus(422)->assertJsonPath('message', '请指定有效的楼层。');
        $this->getJson('/api/wall?floor=0')->assertStatus(422)->assertJsonPath('message', '请指定有效的楼层。');
        $this->getJson('/api/wall?floor=1.5')->assertStatus(422)->assertJsonPath('message', '请指定有效的楼层。');
        $this->getJson('/api/wall?floor=abc')->assertStatus(422)->assertJsonPath('message', '请指定有效的楼层。');
    }

    public function test_wall_returns_only_the_requested_floor_with_photo_url(): void
    {
        Storage::fake('public');

        $created = [];
        for ($i = 1; $i <= 20; $i++) {
            $created[] = $this->createMemorial([
                'pet_name' => '朋友'.$i,
                'message' => '这是第'.$i.'条不该出现在墙列表里的长留言',
            ]);
        }

        $this->assertSame(1, $created[19]['floor']);
        $this->assertSame(19, $created[19]['niche']);
        $this->assertSame(1, Floor::query()->count());

        $withPhoto = $created[3];
        $this->post('/api/memorials/'.$withPhoto['id'].'/photo', [
            'photo' => UploadedFile::fake()->image('friend.jpg', 6, 6),
        ], [
            'X-Edit-Key' => $withPhoto['edit_key'],
            'Accept' => 'application/json',
        ])->assertOk();

        $wall = $this->getJson('/api/wall?floor=1');
        $wall->assertOk();
        $wall->assertJsonPath('floor', 1);
        $wall->assertJsonPath('capacity', 2068);
        $wall->assertJsonCount(20, 'items');

        $items = $wall->json('items');
        $this->assertIsArray($items);
        $this->assertSame(range(0, 19), array_column($items, 'niche'));

        foreach ($items as $item) {
            $this->assertIsArray($item);
            $this->assertArrayHasKey('photo_url', $item);
            $this->assertArrayNotHasKey('message', $item);
            $this->assertArrayNotHasKey('edit_key', $item);
            $this->assertArrayNotHasKey('edit_key_hash', $item);
        }

        $photoItem = collect($items)->firstWhere('id', $withPhoto['id']);
        $this->assertIsArray($photoItem);
        $this->assertTrue($photoItem['has_photo']);
        $this->assertIsString($photoItem['photo_url']);

        $image = $this->fetchPhoto($photoItem['photo_url']);
        $image->assertOk();
        $this->assertStringStartsWith('image/jpeg', (string) $image->headers->get('content-type'));

        $plain = collect($items)->firstWhere('id', $created[0]['id']);
        $this->assertIsArray($plain);
        $this->assertFalse($plain['has_photo']);
        $this->assertNull($plain['photo_url']);

        $this->assertStringNotContainsString('不该出现在墙列表里的长留言', $wall->getContent());

        $this->getJson('/api/wall?floor=2')
            ->assertOk()
            ->assertJsonPath('capacity', 2068)
            ->assertJsonPath('items', []);
        $this->assertSame(1, Floor::query()->count());
    }

    public function test_a_full_floor_opens_the_next_floor_for_new_memorials(): void
    {
        config(['memorial.floor_capacity' => 3]);

        $first = $this->createMemorial(['pet_name' => '一']);
        $second = $this->createMemorial(['pet_name' => '二']);
        $third = $this->createMemorial(['pet_name' => '三']);

        $this->assertSame([1, 0], [$first['floor'], $first['niche']]);
        $this->assertSame([1, 1], [$second['floor'], $second['niche']]);
        $this->assertSame([1, 2], [$third['floor'], $third['niche']]);
        $this->assertSame(1, Floor::query()->count());
        $this->assertSame([1], Floor::query()->orderBy('number')->pluck('number')->all());

        $fourth = $this->createMemorial(['pet_name' => '四']);
        $this->assertSame(2, $fourth['floor']);
        $this->assertSame(0, $fourth['niche']);
        $this->assertSame(2, Floor::query()->count());

        $floorOne = $this->getJson('/api/wall?floor=1');
        $floorOne->assertOk();
        $floorOne->assertJsonPath('floor', 1);
        $floorOne->assertJsonPath('capacity', 3);
        $floorOne->assertJsonCount(3, 'items');
        $this->assertSame(['一', '二', '三'], array_column($floorOne->json('items'), 'pet_name'));

        $floorTwo = $this->getJson('/api/wall?floor=2');
        $floorTwo->assertOk();
        $floorTwo->assertJsonPath('floor', 2);
        $floorTwo->assertJsonPath('capacity', 3);
        $floorTwo->assertJsonCount(1, 'items');
        $floorTwo->assertJsonPath('items.0.id', $fourth['id']);
        $floorTwo->assertJsonPath('items.0.pet_name', '四');
        $floorTwo->assertJsonPath('items.0.niche', 0);
        $floorTwo->assertJsonPath('items.0.photo_url', null);

        $this->getJson('/api/wall?floor=3')
            ->assertOk()
            ->assertJsonCount(0, 'items');
        $this->assertSame(2, Floor::query()->count());
    }
}
