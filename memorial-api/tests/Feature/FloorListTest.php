<?php

namespace Tests\Feature;

use App\Models\Floor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesMemorials;
use Tests\TestCase;

class FloorListTest extends TestCase
{
    use CreatesMemorials;
    use RefreshDatabase;

    public function test_listing_floors_does_not_open_an_empty_second_floor(): void
    {
        $this->getJson('/api/floors')
            ->assertOk()
            ->assertExactJson([
                'floors' => [
                    ['number' => 1, 'theme' => '夜间庭院'],
                ],
                'capacity' => 2068,
            ]);
        $this->assertDatabaseCount('floors', 0);

        $this->createMemorial(['pet_name' => '一楼的猫']);

        $this->getJson('/api/floors')
            ->assertOk()
            ->assertJsonPath('floors.0.number', 1)
            ->assertJsonCount(1, 'floors');
        $this->assertSame([1], Floor::query()->orderBy('number')->pluck('number')->all());
    }

    public function test_second_floor_appears_only_after_the_first_floor_is_full(): void
    {
        config(['memorial.floor_capacity' => 2]);

        $this->createMemorial(['pet_name' => '一']);
        $this->createMemorial(['pet_name' => '二']);
        $this->getJson('/api/floors')
            ->assertOk()
            ->assertJsonCount(1, 'floors');
        $this->assertDatabaseCount('floors', 1);

        $this->createMemorial(['pet_name' => '三']);

        $this->getJson('/api/floors')
            ->assertOk()
            ->assertExactJson([
                'floors' => [
                    ['number' => 1, 'theme' => '夜间庭院'],
                    ['number' => 2, 'theme' => '温暖炉边'],
                ],
                'capacity' => 2,
            ]);
        $this->assertSame([1, 2], Floor::query()->orderBy('number')->pluck('number')->all());
    }
}
