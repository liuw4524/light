<?php

namespace Tests\Feature;

use App\Models\Floor;
use App\Services\InvalidPhotoException;
use App\Services\PhotoInspector;
use App\Support\MemorialSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\CreatesMemorials;
use Tests\TestCase;

class MemorialM3Test extends TestCase
{
    use CreatesMemorials;
    use RefreshDatabase;

    private const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

    private const GIF_BASE64 = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    public function test_archive_with_and_without_photo_and_edit_key_round_trip(): void
    {
        $plain = $this->createMemorial([
            'pet_name' => '豆豆',
            'species' => '狗',
            'born' => '2016',
            'passed' => '2024',
            'message' => '想你。',
        ]);
        $this->assertFalse($plain['has_photo']);
        $this->assertNull($plain['photo_url']);
        $this->assertIsString($plain['edit_key']);
        $this->assertSame(1, $plain['floor']);
        $this->assertSame(0, $plain['niche']);

        $withPhoto = $this->createMemorial([
            'pet_name' => '小橘',
            'species' => '猫',
            'photo_base64' => self::PNG_BASE64,
        ]);
        $this->assertTrue($withPhoto['has_photo']);
        $this->assertIsString($withPhoto['photo_url']);
        $this->assertSame(1, $withPhoto['floor']);
        $this->assertSame(1, $withPhoto['niche']);
        $this->assertSame(1, Floor::query()->count());

        $wrong = $this->patchJson('/api/memorials/'.$withPhoto['id'], [
            'pet_name' => '不该改成这个',
            'message' => '也不该留下',
        ], [
            'X-Edit-Key' => 'wrong-edit-key',
        ]);
        $wrong->assertForbidden();
        $wrong->assertJsonPath('message', '编辑密钥不正确。');
        $this->assertSame('小橘', $this->getJson('/api/memorials/'.$withPhoto['id'])->json('pet_name'));

        $wrongDelete = $this->deleteJson('/api/memorials/'.$plain['id'], [
            'edit_key' => 'still-wrong',
        ]);
        $wrongDelete->assertForbidden();
        $wrongDelete->assertJsonPath('message', '编辑密钥不正确。');
        $this->assertDatabaseHas('memorials', ['id' => $plain['id']]);

        $updated = $this->patchJson('/api/memorials/'.$withPhoto['id'], [
            'pet_name' => '小橘改名',
            'species' => '猫',
            'born' => '2015',
            'passed' => '2024',
            'message' => '新的一句话',
            'photo_base64' => self::PNG_BASE64,
        ], [
            'X-Edit-Key' => $withPhoto['edit_key'],
        ]);
        $updated->assertOk();
        $updated->assertJsonPath('pet_name', '小橘改名');
        $updated->assertJsonPath('message', '新的一句话');
        $updated->assertJsonPath('born', '2015');
        $updated->assertJsonPath('has_photo', true);
        $updated->assertJsonPath('floor', 1);
        $updated->assertJsonPath('niche', 1);
        $this->assertArrayNotHasKey('edit_key', $updated->json());

        $this->getJson('/api/memorials/'.$withPhoto['id'])
            ->assertOk()
            ->assertJsonPath('pet_name', '小橘改名')
            ->assertJsonPath('message', '新的一句话');
    }

    public function test_field_rules_years_and_default_floor_capacity(): void
    {
        $this->assertSame(2068, config('memorial.floor_capacity'));
        $this->assertSame(2068, MemorialSettings::floorCapacity());

        $longName = $this->postJson('/api/memorials', $this->memorialPayload([
            'pet_name' => str_repeat('喵', 21),
        ]));
        $longName->assertStatus(422);
        $longName->assertJsonPath('message', '宠物名字不能超过 20 个字。');

        $longMessage = $this->postJson('/api/memorials', $this->memorialPayload([
            'message' => str_repeat('啊', 201),
        ]));
        $longMessage->assertStatus(422);
        $longMessage->assertJsonPath('message', '想说的话不能超过 200 个字。');

        $year = $this->postJson('/api/memorials', $this->memorialPayload([
            'born' => '2020',
            'passed' => '2019',
        ]));
        $year->assertStatus(422);
        $year->assertJsonPath('message', '离世年份不能早于出生年份。');
        $year->assertJsonPath('errors.passed.0', '离世年份不能早于出生年份。');

        $sameYear = $this->createMemorial([
            'born' => '2018',
            'passed' => '2018',
        ]);
        $this->assertSame('2018', $sameYear['passed']);
        $this->assertSame(1, $sameYear['floor']);

        $created = $this->createMemorial(['pet_name' => '容量']);
        $this->patchJson('/api/memorials/'.$created['id'], [
            'passed' => '2010',
        ], [
            'X-Edit-Key' => $created['edit_key'],
        ])->assertStatus(422)->assertJsonPath('message', '离世年份不能早于出生年份。');

        $wall = $this->getJson('/api/wall?floor=1');
        $wall->assertOk();
        $wall->assertJsonPath('capacity', 2068);
        $wall->assertJsonPath('floor', 1);
        $this->assertSame(1, Floor::query()->count());
        $this->getJson('/api/wall?floor=2')
            ->assertOk()
            ->assertJsonPath('capacity', 2068)
            ->assertJsonCount(0, 'items');
        $this->assertSame(1, Floor::query()->count());
    }

    public function test_photo_format_size_and_server_upload_limits(): void
    {
        $this->assertSame(5 * 1024 * 1024, MemorialSettings::photoMaxBytes());

        $ini = (string) file_get_contents(base_path('php.d/uploads.ini'));
        $this->assertMatchesRegularExpression('/upload_max_filesize\s*=\s*6M/', $ini);
        $this->assertMatchesRegularExpression('/post_max_size\s*=\s*8M/', $ini);
        $this->assertGreaterThanOrEqual(6 * 1024 * 1024, $this->iniBytes($ini, 'upload_max_filesize'));
        $this->assertGreaterThanOrEqual(8 * 1024 * 1024, $this->iniBytes($ini, 'post_max_size'));
        $this->assertGreaterThanOrEqual(
            $this->iniBytes($ini, 'upload_max_filesize'),
            $this->iniBytes($ini, 'post_max_size'),
        );

        $serve = (string) file_get_contents(dirname(base_path()).'/scripts/serve-api.sh');
        $this->assertStringContainsString('PHP_INI_SCAN_DIR', $serve);
        $this->assertStringContainsString('php.d', $serve);
        $this->assertStringContainsString('upload_max_filesize', $serve);

        $gif = $this->postJson('/api/memorials', $this->memorialPayload([
            'pet_name' => '格式不对',
            'photo_base64' => self::GIF_BASE64,
        ]));
        $gif->assertStatus(422);
        $gif->assertJsonPath('message', '照片只支持 jpeg、png 或 webp。');
        $this->assertDatabaseMissing('memorials', ['pet_name' => '格式不对']);

        $inspector = new PhotoInspector;
        $png = (string) base64_decode(self::PNG_BASE64, true);
        $this->assertSame('png', $inspector->fromBytes($png)->extension);

        try {
            $inspector->fromBytes(str_repeat('a', (5 * 1024 * 1024) + 1));
            $this->fail('超过 5MB 的照片应当被拒绝。');
        } catch (InvalidPhotoException $exception) {
            $this->assertSame('照片不能超过 5MB。', $exception->getMessage());
        }

        $oversized = base64_encode(str_repeat("\0", (5 * 1024 * 1024) + 8));
        $this->assertLessThan(8000000, strlen($oversized));
        $tooBig = $this->postJson('/api/memorials', $this->memorialPayload([
            'pet_name' => '太大了',
            'photo_base64' => $oversized,
        ]));
        $tooBig->assertStatus(422);
        $tooBig->assertJsonPath('message', '照片不能超过 5MB。');
        $this->assertStringNotContainsString('validation.', $tooBig->getContent());
        $this->assertDatabaseMissing('memorials', ['pet_name' => '太大了']);
    }

    private function iniBytes(string $ini, string $key): int
    {
        $this->assertSame(1, preg_match('/'.$key.'\s*=\s*(\d+)M/', $ini, $matches));

        return ((int) $matches[1]) * 1024 * 1024;
    }
}
