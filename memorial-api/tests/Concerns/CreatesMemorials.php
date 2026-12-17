<?php

namespace Tests\Concerns;

use Illuminate\Testing\TestResponse;

trait CreatesMemorials
{
    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    protected function memorialPayload(array $overrides = []): array
    {
        return array_merge([
            'pet_name' => '阿咪',
            'species' => '猫',
            'born' => '2016',
            'passed' => '2024-03-01',
            'message' => '一直在。',
            'sex' => '母',
        ], $overrides);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    protected function createMemorial(array $overrides = []): array
    {
        $response = $this->postJson('/api/memorials', $this->memorialPayload($overrides));
        $response->assertCreated();

        /** @var array<string, mixed> $json */
        $json = $response->json();

        return $json;
    }

    protected function fetchPhoto(string $url): TestResponse
    {
        $parts = parse_url($url);
        $this->assertIsArray($parts);

        $path = $parts['path'] ?? '/';
        if (isset($parts['query']) && is_string($parts['query']) && $parts['query'] !== '') {
            $path .= '?'.$parts['query'];
        }

        return $this->get($path);
    }
}
