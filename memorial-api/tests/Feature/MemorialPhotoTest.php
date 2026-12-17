<?php

namespace Tests\Feature;

use App\Models\Memorial;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\File\UploadedFile as SymfonyUploadedFile;
use Tests\Concerns\CreatesMemorials;
use Tests\TestCase;

class MemorialPhotoTest extends TestCase
{
    use CreatesMemorials;
    use RefreshDatabase;

    private const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');
    }

    public function test_upload_jpeg_then_detail_photo_url_can_be_opened(): void
    {
        $created = $this->createMemorial();
        $file = UploadedFile::fake()->image('pet.jpg', 8, 8);
        $bytes = (string) file_get_contents($file->getPathname());

        $uploaded = $this->post('/api/memorials/'.$created['id'].'/photo', [
            'photo' => $file,
        ], [
            'X-Edit-Key' => $created['edit_key'],
            'Accept' => 'application/json',
        ]);

        $uploaded->assertOk();
        $uploaded->assertJsonPath('photo_v', 1);
        $this->assertIsString($uploaded->json('photo_url'));
        $this->assertStringContainsString('/api/memorials/'.$created['id'].'/photo', (string) $uploaded->json('photo_url'));

        $detail = $this->getJson('/api/memorials/'.$created['id']);
        $detail->assertOk();
        $detail->assertJsonPath('has_photo', true);
        $detail->assertJsonPath('photo_url', $uploaded->json('photo_url'));
        $detail->assertJsonPath('photo_v', 1);

        $image = $this->fetchPhoto((string) $detail->json('photo_url'));
        $image->assertOk();
        $this->assertStringStartsWith('image/jpeg', (string) $image->headers->get('content-type'));
        $this->assertSame($bytes, $image->getContent());
    }

    public function test_png_and_webp_are_accepted_and_gif_or_oversize_is_rejected(): void
    {
        $created = $this->createMemorial();
        $png = base64_decode(self::PNG_BASE64, true);
        $this->assertIsString($png);

        $pngUpload = $this->post('/api/memorials/'.$created['id'].'/photo', [
            'photo' => UploadedFile::fake()->createWithContent('pet.png', $png),
        ], [
            'X-Edit-Key' => $created['edit_key'],
            'Accept' => 'application/json',
        ]);
        $pngUpload->assertOk();
        $pngImage = $this->fetchPhoto((string) $pngUpload->json('photo_url'));
        $pngImage->assertOk();
        $this->assertStringStartsWith('image/png', (string) $pngImage->headers->get('content-type'));
        $this->assertSame($png, $pngImage->getContent());

        $webp = $this->tinyWebp();
        $webpUpload = $this->post('/api/memorials/'.$created['id'].'/photo', [
            'photo' => UploadedFile::fake()->createWithContent('pet.webp', $webp),
        ], [
            'X-Edit-Key' => $created['edit_key'],
            'Accept' => 'application/json',
        ]);
        $webpUpload->assertOk();
        $webpUpload->assertJsonPath('photo_v', 2);
        $webpImage = $this->fetchPhoto((string) $webpUpload->json('photo_url'));
        $webpImage->assertOk();
        $this->assertStringStartsWith('image/webp', (string) $webpImage->headers->get('content-type'));
        $this->assertSame($webp, $webpImage->getContent());

        $gif = base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', true);
        $this->assertIsString($gif);
        $rejectedGif = $this->post('/api/memorials/'.$created['id'].'/photo', [
            'photo' => UploadedFile::fake()->createWithContent('pet.jpg', $gif),
        ], [
            'X-Edit-Key' => $created['edit_key'],
            'Accept' => 'application/json',
        ]);
        $rejectedGif->assertStatus(422);
        $rejectedGif->assertJsonPath('message', '照片只支持 jpeg、png 或 webp。');

        $oversize = $this->post('/api/memorials/'.$created['id'].'/photo', [
            'photo' => UploadedFile::fake()->image('big.jpg')->size(5121),
        ], [
            'X-Edit-Key' => $created['edit_key'],
            'Accept' => 'application/json',
        ]);
        $oversize->assertStatus(422);
        $oversize->assertJsonPath('message', '照片不能超过 5MB。');

        $this->assertSame(2, Memorial::query()->findOrFail($created['id'])->photo_v);
    }

    public function test_replacing_a_photo_bumps_version_and_removes_the_previous_file(): void
    {
        $created = $this->createMemorial();
        $png = (string) base64_decode(self::PNG_BASE64, true);

        $this->post('/api/memorials/'.$created['id'].'/photo', [
            'photo' => UploadedFile::fake()->createWithContent('first.png', $png),
            'edit_key' => $created['edit_key'],
        ], [
            'Accept' => 'application/json',
        ])->assertOk();

        $firstPath = Memorial::query()->findOrFail($created['id'])->photo_path;
        $this->assertIsString($firstPath);
        Storage::disk('public')->assertExists($firstPath);

        $jpeg = UploadedFile::fake()->image('second.jpg', 4, 4);
        $second = $this->post('/api/memorials/'.$created['id'].'/photo', [
            'photo' => $jpeg,
        ], [
            'X-Edit-Key' => $created['edit_key'],
            'Accept' => 'application/json',
        ]);
        $second->assertOk();
        $second->assertJsonPath('photo_v', 2);

        Storage::disk('public')->assertMissing($firstPath);
        $secondPath = Memorial::query()->findOrFail($created['id'])->photo_path;
        $this->assertIsString($secondPath);
        $this->assertNotSame($firstPath, $secondPath);
        Storage::disk('public')->assertExists($secondPath);
    }

    public function test_wrong_edit_key_cannot_replace_a_photo(): void
    {
        $created = $this->createMemorial();

        $wrong = $this->post('/api/memorials/'.$created['id'].'/photo', [
            'photo' => UploadedFile::fake()->image('pet.jpg'),
        ], [
            'X-Edit-Key' => 'nope',
            'Accept' => 'application/json',
        ]);
        $wrong->assertForbidden();
        $wrong->assertJsonPath('message', '编辑密钥不正确。');

        $missing = $this->post('/api/memorials/'.$created['id'].'/photo', [
            'photo' => UploadedFile::fake()->image('pet.jpg'),
        ], [
            'Accept' => 'application/json',
        ]);
        $missing->assertStatus(422);
        $missing->assertJsonPath('message', '请提供编辑密钥。');

        $row = Memorial::query()->findOrFail($created['id']);
        $this->assertFalse($row->has_photo);
        $this->assertNull($row->photo_path);
        Storage::disk('public')->assertDirectoryEmpty('memorials/'.$created['id']);
    }

    public function test_create_can_attach_a_base64_photo_and_rejects_invalid_bytes(): void
    {
        $png = (string) base64_decode(self::PNG_BASE64, true);
        $created = $this->createMemorial([
            'photo_base64' => 'data:image/png;base64,'.self::PNG_BASE64,
        ]);

        $this->assertTrue($created['has_photo']);
        $this->assertSame(1, $created['photo_v']);
        $image = $this->fetchPhoto((string) $created['photo_url']);
        $image->assertOk();
        $this->assertSame($png, $image->getContent());

        $invalid = $this->postJson('/api/memorials', $this->memorialPayload([
            'pet_name' => '无效照片',
            'photo_base64' => 'data:image/png;base64,'.base64_encode('not-an-image'),
        ]));
        $invalid->assertStatus(422);
        $invalid->assertJsonPath('message', '照片只支持 jpeg、png 或 webp。');
        $this->assertDatabaseMissing('memorials', ['pet_name' => '无效照片']);
    }

    public function test_php_rejected_upload_returns_chinese_instead_of_validation_uploaded(): void
    {
        $created = $this->createMemorial();
        $path = tempnam(sys_get_temp_dir(), 'ini-size');
        $this->assertIsString($path);
        file_put_contents($path, 'x');

        $file = new SymfonyUploadedFile($path, 'pet.png', 'image/png', UPLOAD_ERR_INI_SIZE, true);

        $response = $this->post('/api/memorials/'.$created['id'].'/photo', [
            'photo' => $file,
        ], [
            'X-Edit-Key' => $created['edit_key'],
            'Accept' => 'application/json',
        ]);

        $response->assertStatus(422);
        $response->assertJsonPath(
            'message',
            '照片没有上传成功。请确认文件不超过 5MB，并且是 jpeg、png 或 webp。',
        );
        $this->assertStringNotContainsString('validation.uploaded', $response->getContent());
        @unlink($path);
    }

    public function test_photo_route_without_a_file_is_chinese_not_found(): void
    {
        $created = $this->createMemorial();

        $this->get('/api/memorials/'.$created['id'].'/photo')
            ->assertNotFound()
            ->assertJsonPath('message', '还没有照片。');
    }

    public function test_deleting_a_memorial_removes_its_photo(): void
    {
        $created = $this->createMemorial([
            'photo_base64' => self::PNG_BASE64,
        ]);
        $path = Memorial::query()->findOrFail($created['id'])->photo_path;
        $this->assertIsString($path);
        Storage::disk('public')->assertExists($path);

        $this->deleteJson('/api/memorials/'.$created['id'], [], [
            'X-Edit-Key' => $created['edit_key'],
        ])->assertOk();

        Storage::disk('public')->assertMissing($path);
    }

    private function tinyWebp(): string
    {
        $image = imagecreatetruecolor(2, 2);
        $color = imagecolorallocate($image, 12, 80, 40);
        imagefill($image, 0, 0, $color === false ? 0 : $color);
        ob_start();
        imagewebp($image);
        $bytes = ob_get_clean();
        imagedestroy($image);
        $this->assertIsString($bytes);
        $this->assertNotSame('', $bytes);

        return $bytes;
    }
}
