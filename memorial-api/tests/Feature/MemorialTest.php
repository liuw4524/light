<?php

namespace Tests\Feature;

use App\Models\Memorial;
use App\Services\EditKey;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\Concerns\CreatesMemorials;
use Tests\TestCase;

class MemorialTest extends TestCase
{
    use CreatesMemorials;
    use RefreshDatabase;

    public function test_create_then_get_round_trips_fields_without_leaking_the_edit_key(): void
    {
        $created = $this->createMemorial([
            'owner_name' => '小林',
            'cc' => 'cn',
        ]);

        $this->assertIsInt($created['id']);
        $this->assertSame(1, $created['floor']);
        $this->assertSame(0, $created['niche']);
        $this->assertSame('阿咪', $created['pet_name']);
        $this->assertSame('猫', $created['species']);
        $this->assertSame('2016', $created['born']);
        $this->assertSame('2024-03-01', $created['passed']);
        $this->assertSame('一直在。', $created['message']);
        $this->assertSame('母', $created['sex']);
        $this->assertSame('小林', $created['owner_name']);
        $this->assertSame('CN', $created['cc']);
        $this->assertSame(0, $created['candles']);
        $this->assertSame(0, $created['flowers']);
        $this->assertFalse($created['has_photo']);
        $this->assertNull($created['photo_url']);
        $this->assertSame(0, $created['photo_v']);
        $this->assertFalse($created['eternal']);
        $this->assertIsString($created['handle']);
        $this->assertMatchesRegularExpression('/^阿咪-[a-z0-9]+$/', $created['handle']);
        $this->assertIsString($created['edit_key']);
        $this->assertGreaterThanOrEqual(40, strlen($created['edit_key']));

        $row = Memorial::query()->findOrFail($created['id']);
        $this->assertSame(EditKey::hash($created['edit_key']), $row->edit_key_hash);
        $this->assertNotSame($created['edit_key'], $row->edit_key_hash);
        $this->assertDatabaseMissing('memorials', [
            'edit_key_hash' => $created['edit_key'],
        ]);

        $byId = $this->getJson('/api/memorials/'.$created['id']);
        $byId->assertOk();
        $byId->assertJsonPath('pet_name', '阿咪');
        $byId->assertJsonPath('handle', $created['handle']);
        $this->assertArrayNotHasKey('edit_key', $byId->json());
        $this->assertArrayNotHasKey('edit_key_hash', $byId->json());

        $byHandle = $this->getJson('/api/memorials/'.rawurlencode($created['handle']));
        $byHandle->assertOk();
        $byHandle->assertJsonPath('id', $created['id']);
        $this->assertArrayNotHasKey('edit_key', $byHandle->json());
    }

    public function test_same_pet_name_gets_unique_handles(): void
    {
        $first = $this->createMemorial();
        $second = $this->createMemorial();

        $this->assertNotSame($first['handle'], $second['handle']);
        $this->assertSame(1, $second['floor']);
        $this->assertSame(1, $second['niche']);
    }

    public function test_client_cannot_set_counters_or_eternal_on_create(): void
    {
        $created = $this->createMemorial([
            'candles' => 99,
            'flowers' => 12,
            'eternal' => true,
            'niche' => 7,
            'floor' => 9,
        ]);

        $this->assertSame(0, $created['candles']);
        $this->assertSame(0, $created['flowers']);
        $this->assertFalse($created['eternal']);
        $this->assertSame(1, $created['floor']);
        $this->assertSame(0, $created['niche']);
    }

    public function test_update_accepts_header_or_body_edit_key_and_keeps_place(): void
    {
        $created = $this->createMemorial();

        $patched = $this->patchJson('/api/memorials/'.$created['id'], [
            'pet_name' => '阿咪改名',
            'message' => '新的一句话',
        ], [
            'X-Edit-Key' => $created['edit_key'],
        ]);

        $patched->assertOk();
        $patched->assertJsonPath('pet_name', '阿咪改名');
        $patched->assertJsonPath('message', '新的一句话');
        $patched->assertJsonPath('handle', $created['handle']);
        $patched->assertJsonPath('floor', 1);
        $patched->assertJsonPath('niche', 0);
        $this->assertArrayNotHasKey('edit_key', $patched->json());

        $this->assertSame(
            EditKey::hash($created['edit_key']),
            Memorial::query()->findOrFail($created['id'])->edit_key_hash,
        );

        $put = $this->putJson('/api/memorials/'.rawurlencode($created['handle']), [
            'edit_key' => $created['edit_key'],
            'species' => '英短',
            'cc' => 'jp',
        ]);

        $put->assertOk();
        $put->assertJsonPath('species', '英短');
        $put->assertJsonPath('cc', 'JP');
        $put->assertJsonPath('pet_name', '阿咪改名');
    }

    public function test_wrong_or_missing_edit_key_cannot_update_or_delete(): void
    {
        $created = $this->createMemorial();

        $wrongUpdate = $this->patchJson('/api/memorials/'.$created['id'], [
            'pet_name' => '被改掉',
        ], [
            'X-Edit-Key' => 'not-the-key',
        ]);
        $wrongUpdate->assertForbidden();
        $wrongUpdate->assertJsonPath('message', '编辑密钥不正确。');

        $missingUpdate = $this->patchJson('/api/memorials/'.$created['id'], [
            'pet_name' => '被改掉',
        ]);
        $missingUpdate->assertStatus(422);
        $missingUpdate->assertJsonPath('message', '请提供编辑密钥。');

        $wrongDelete = $this->deleteJson('/api/memorials/'.$created['id'], [], [
            'X-Edit-Key' => 'still-wrong',
        ]);
        $wrongDelete->assertForbidden();
        $wrongDelete->assertJsonPath('message', '编辑密钥不正确。');

        $missingDelete = $this->deleteJson('/api/memorials/'.$created['id']);
        $missingDelete->assertStatus(422);
        $missingDelete->assertJsonPath('message', '请提供编辑密钥。');

        $this->assertSame('阿咪', Memorial::query()->findOrFail($created['id'])->pet_name);
        $this->getJson('/api/memorials/'.$created['id'])->assertOk()->assertJsonPath('pet_name', '阿咪');
    }

    public function test_owner_can_delete_with_edit_key_in_header_or_body(): void
    {
        $byHeader = $this->createMemorial(['pet_name' => 'header']);
        $this->deleteJson('/api/memorials/'.$byHeader['id'], [], [
            'X-Edit-Key' => $byHeader['edit_key'],
        ])->assertOk()->assertJsonPath('message', '已删除这份纪念。');

        $this->getJson('/api/memorials/'.$byHeader['id'])
            ->assertNotFound()
            ->assertJsonPath('message', '没有找到这份纪念。');

        $byBody = $this->createMemorial(['pet_name' => 'body']);
        $this->deleteJson('/api/memorials/'.$byBody['handle'], [
            'edit_key' => $byBody['edit_key'],
        ])->assertOk();

        $this->assertDatabaseMissing('memorials', ['id' => $byBody['id']]);
    }

    public function test_validation_errors_are_chinese_and_optional_fields_can_be_empty(): void
    {
        $missing = $this->postJson('/api/memorials', [
            'species' => '猫',
        ]);
        $missing->assertStatus(422);
        $missing->assertJsonPath('message', '请填写宠物名字。');
        $missing->assertSee('请填写宠物名字。', false);
        $missing->assertJsonPath('errors.pet_name.0', '请填写宠物名字。');

        $badDate = $this->postJson('/api/memorials', $this->memorialPayload([
            'born' => '上个月',
        ]));
        $badDate->assertStatus(422);
        $this->assertStringContainsString('出生时间', (string) $badDate->json('message'));

        $created = $this->createMemorial([
            'born' => null,
            'passed' => '',
            'message' => null,
            'sex' => null,
        ]);
        $this->assertNull($created['born']);
        $this->assertNull($created['passed']);
        $this->assertNull($created['message']);
        $this->assertNull($created['sex']);
        $this->assertNull($created['owner_name']);
        $this->assertNull($created['cc']);
    }

    public function test_memorials_are_not_modeled_to_expire_when_unpaid(): void
    {
        $this->assertTrue(Schema::hasTable('memorials'));
        $this->assertTrue(Schema::hasColumn('memorials', 'eternal'));
        $this->assertFalse(Schema::hasColumn('memorials', 'expires_at'));
        $this->assertFalse(Schema::hasColumn('memorials', 'deleted_at'));
        $this->assertFalse(Schema::hasColumn('memorials', 'edit_key'));
    }
}
