<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * 伪造的 UploadedFile 不经过 PHP 的 rfc1867，测不到 upload_max_filesize=2M。
 * 这里用真实 multipart，打到 scripts/serve-api.sh 拉起的 php artisan serve。
 */
class RealPhotoUploadTest extends TestCase
{
    private const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

    public function test_real_multipart_accepts_a_png_between_2mb_and_5mb(): void
    {
        if (! function_exists('curl_init')) {
            $this->markTestSkipped('需要 curl 扩展才能发送真实 multipart。');
        }

        // phpunit.xml 把 DB_DATABASE 设成 :memory:。这个值若传给 serve，
        // 请求进程会连上一份没有表的内存库。启动前先拿掉，让它使用 .env 里的 SQLite 文件。
        $server = $this->withoutPhpunitDatabase(fn (): array => $this->startApi());
        $createdId = null;
        $editKey = null;
        $files = [];

        try {
            $created = $this->request($server['port'], 'POST', '/api/memorials', [
                'json' => [
                    'pet_name' => '真实上传',
                    'species' => '猫',
                ],
            ]);
            $this->assertSame(201, $created['status'], $created['body']);
            $createdId = $created['json']['id'] ?? null;
            $editKey = $created['json']['edit_key'] ?? null;
            $this->assertIsInt($createdId);
            $this->assertIsString($editKey);

            $withinLimit = $this->pngFile(3 * 1024 * 1024);
            $files[] = $withinLimit;
            $this->assertGreaterThan(2 * 1024 * 1024, filesize($withinLimit));
            $this->assertLessThanOrEqual(5 * 1024 * 1024, filesize($withinLimit));

            $uploaded = $this->request($server['port'], 'POST', '/api/memorials/'.$createdId.'/photo', [
                'file' => $withinLimit,
                'edit_key' => $editKey,
            ]);
            $this->assertSame(200, $uploaded['status'], $uploaded['body']);
            $this->assertSame(1, $uploaded['json']['photo_v'] ?? null, $uploaded['body']);

            $detail = $this->request($server['port'], 'GET', '/api/memorials/'.$createdId);
            $this->assertSame(200, $detail['status'], $detail['body']);
            $this->assertTrue($detail['json']['has_photo'] ?? false);
            $photoUrl = $detail['json']['photo_url'] ?? '';
            $this->assertIsString($photoUrl);
            $this->assertStringContainsString('/api/memorials/'.$createdId.'/photo', $photoUrl);

            $image = $this->request($server['port'], 'GET', '/api/memorials/'.$createdId.'/photo?v=1');
            $this->assertSame(200, $image['status'], $image['body']);
            $this->assertStringStartsWith('image/png', $image['content_type']);
            $this->assertSame(hash_file('sha256', $withinLimit), hash('sha256', $image['body']));

            $overAppLimit = $this->pngFile((5 * 1024 * 1024) + (64 * 1024));
            $files[] = $overAppLimit;
            $this->assertLessThan(6 * 1024 * 1024, filesize($overAppLimit));
            $tooBig = $this->request($server['port'], 'POST', '/api/memorials/'.$createdId.'/photo', [
                'file' => $overAppLimit,
                'edit_key' => $editKey,
            ]);
            $this->assertSame(422, $tooBig['status'], $tooBig['body']);
            $this->assertSame('照片不能超过 5MB。', $tooBig['json']['message'] ?? null);
            $this->assertStringNotContainsString('validation.uploaded', $tooBig['body']);

            $overPhpLimit = $this->pngFile(7 * 1024 * 1024);
            $files[] = $overPhpLimit;
            $rejectedByPhp = $this->request($server['port'], 'POST', '/api/memorials/'.$createdId.'/photo', [
                'file' => $overPhpLimit,
                'edit_key' => $editKey,
            ]);
            $this->assertSame(422, $rejectedByPhp['status'], $rejectedByPhp['body']);
            $this->assertSame(
                '照片没有上传成功。请确认文件不超过 5MB，并且是 jpeg、png 或 webp。',
                $rejectedByPhp['json']['message'] ?? null,
            );
            $this->assertStringNotContainsString('validation.uploaded', $rejectedByPhp['body']);

            $still = $this->request($server['port'], 'GET', '/api/memorials/'.$createdId);
            $this->assertSame(1, $still['json']['photo_v'] ?? null);
        } finally {
            if (is_int($createdId) && is_string($editKey)) {
                $this->request($server['port'], 'DELETE', '/api/memorials/'.$createdId, [
                    'edit_key' => $editKey,
                ]);
            }
            $this->stopApi($server);
            foreach ($files as $file) {
                @unlink($file);
            }
        }
    }

    /**
     * @template T
     *
     * @param  callable(): T  $callback
     * @return T
     */
    private function withoutPhpunitDatabase(callable $callback): mixed
    {
        $keys = ['DB_CONNECTION', 'DB_DATABASE', 'DB_URL'];
        $saved = [];
        foreach ($keys as $key) {
            $saved[$key] = getenv($key);
            putenv($key);
            unset($_ENV[$key], $_SERVER[$key]);
        }

        try {
            return $callback();
        } finally {
            foreach ($saved as $key => $value) {
                if (! is_string($value)) {
                    continue;
                }
                putenv($key.'='.$value);
                $_ENV[$key] = $value;
                $_SERVER[$key] = $value;
            }
        }
    }

    /**
     * @return array{port: int, process: resource, log: string}
     */
    private function startApi(): array
    {
        $port = $this->freePort();
        $log = tempnam(sys_get_temp_dir(), 'memorial-api');
        $this->assertIsString($log);
        $script = dirname(base_path()).'/scripts/serve-api.sh';
        $this->assertFileExists($script);

        $process = proc_open(
            ['bash', $script, '127.0.0.1', (string) $port],
            [
                0 => ['pipe', 'r'],
                1 => ['file', $log, 'a'],
                2 => ['file', $log, 'a'],
            ],
            $pipes,
            dirname(base_path()),
        );
        $this->assertIsResource($process);
        fclose($pipes[0]);

        $ready = false;
        for ($i = 0; $i < 50; $i++) {
            $health = $this->request($port, 'GET', '/api/health');
            if ($health['status'] === 200 && ($health['json']['ok'] ?? null) === true) {
                $ready = true;
                break;
            }
            usleep(200000);
        }

        if (! $ready) {
            $output = (string) file_get_contents($log);
            $this->stopApi(['port' => $port, 'process' => $process, 'log' => $log]);
            $this->fail("API 没有在 {$port} 端口就绪。\n".$output);
        }

        return [
            'port' => $port,
            'process' => $process,
            'log' => $log,
        ];
    }

    /**
     * @param  array{port: int, process: resource, log: string}  $server
     */
    private function stopApi(array $server): void
    {
        $status = proc_get_status($server['process']);
        if ($status['running']) {
            proc_terminate($server['process']);
            $deadline = microtime(true) + 5;
            do {
                $status = proc_get_status($server['process']);
                if (! $status['running']) {
                    break;
                }
                usleep(100000);
            } while (microtime(true) < $deadline);

            if ($status['running']) {
                proc_terminate($server['process'], 9);
            }
        }
        proc_close($server['process']);
        $this->stopListeners($server['port']);
        @unlink($server['log']);
    }

    private function stopListeners(int $port): void
    {
        $lines = [];
        exec('ps -eo pid,args', $lines);
        foreach ($lines as $line) {
            if (! str_contains($line, '127.0.0.1:'.$port) && ! str_contains($line, '--port='.$port)) {
                continue;
            }
            if (preg_match('/^\s*(\d+)\s+/', $line, $matches) !== 1) {
                continue;
            }
            $pid = (int) $matches[1];
            if ($pid > 0 && $pid !== getmypid()) {
                posix_kill($pid, SIGTERM);
            }
        }
    }

    private function freePort(): int
    {
        $socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $error);
        $this->assertIsResource($socket, $error);
        $name = stream_socket_get_name($socket, false);
        fclose($socket);
        $this->assertIsString($name);

        return (int) substr(strrchr($name, ':'), 1);
    }

    private function pngFile(int $bytes): string
    {
        $png = base64_decode(self::PNG, true);
        $this->assertIsString($png);
        $this->assertGreaterThan(strlen($png), $bytes);

        $path = tempnam(sys_get_temp_dir(), 'png');
        $this->assertIsString($path);
        $handle = fopen($path, 'wb');
        $this->assertIsResource($handle);
        fwrite($handle, $png);
        $remain = $bytes - strlen($png);
        $chunk = str_repeat("\0", 1024 * 1024);
        while ($remain > 0) {
            $slice = substr($chunk, 0, min($remain, strlen($chunk)));
            fwrite($handle, $slice);
            $remain -= strlen($slice);
        }
        fclose($handle);
        $this->assertSame($bytes, filesize($path));

        return $path;
    }

    /**
     * @param  array{json?: array<string, mixed>, file?: string, edit_key?: string}  $options
     * @return array{status: int, body: string, json: array<string, mixed>, content_type: string}
     */
    private function request(int $port, string $method, string $path, array $options = []): array
    {
        $curl = curl_init('http://127.0.0.1:'.$port.$path);
        if ($curl === false) {
            return [
                'status' => 0,
                'body' => '',
                'json' => [],
                'content_type' => '',
            ];
        }

        $headers = ['Accept: application/json'];
        if (isset($options['edit_key'])) {
            $headers[] = 'X-Edit-Key: '.$options['edit_key'];
        }

        $curlOptions = [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_HEADER => true,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => 30,
        ];

        if (isset($options['json'])) {
            $headers[] = 'Content-Type: application/json';
            $curlOptions[CURLOPT_HTTPHEADER] = $headers;
            $curlOptions[CURLOPT_POSTFIELDS] = json_encode($options['json'], JSON_UNESCAPED_UNICODE);
        }

        if (isset($options['file'])) {
            $curlOptions[CURLOPT_POSTFIELDS] = [
                'photo' => new \CURLFile($options['file'], 'image/png', 'pet.png'),
            ];
        }

        curl_setopt_array($curl, $curlOptions);
        $raw = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $headerSize = (int) curl_getinfo($curl, CURLINFO_HEADER_SIZE);
        curl_close($curl);

        $raw = is_string($raw) ? $raw : '';
        $header = substr($raw, 0, $headerSize);
        $body = substr($raw, $headerSize);
        $contentType = '';
        if (preg_match('/^Content-Type:\s*(.+)$/mi', $header, $matches) === 1) {
            $contentType = trim($matches[1]);
        }

        $decoded = json_decode($body, true);

        return [
            'status' => $status,
            'body' => $body,
            'json' => is_array($decoded) ? $decoded : [],
            'content_type' => $contentType,
        ];
    }
}
