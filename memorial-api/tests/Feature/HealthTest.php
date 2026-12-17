<?php

namespace Tests\Feature;

use Tests\TestCase;

class HealthTest extends TestCase
{
    public function test_health_endpoint_returns_service_status(): void
    {
        $response = $this->getJson('/api/health');

        $response->assertOk();
        $response->assertExactJson([
            'ok' => true,
            'service' => 'memorial-api',
        ]);
    }

    public function test_health_allows_local_vite_origins(): void
    {
        foreach (['http://localhost:5173', 'http://127.0.0.1:5173'] as $origin) {
            $response = $this->withHeaders([
                'Origin' => $origin,
            ])->getJson('/api/health');

            $response->assertOk();
            $response->assertHeader('Access-Control-Allow-Origin', $origin);
        }
    }

    public function test_health_allows_origin_from_env(): void
    {
        $origin = 'http://extra.local:5173';

        $response = $this->withHeaders([
            'Origin' => $origin,
        ])->getJson('/api/health');

        $response->assertOk();
        $response->assertHeader('Access-Control-Allow-Origin', $origin);
    }

    public function test_health_hides_unknown_origins(): void
    {
        $response = $this->withHeaders([
            'Origin' => 'http://evil.example',
        ])->getJson('/api/health');

        $response->assertOk();
        $response->assertHeaderMissing('Access-Control-Allow-Origin');
    }

    public function test_preflight_from_vite_origin(): void
    {
        $origin = 'http://127.0.0.1:5173';

        $response = $this->withHeaders([
            'Origin' => $origin,
            'Access-Control-Request-Method' => 'GET',
        ])->options('/api/health');

        $response->assertNoContent();
        $response->assertHeader('Access-Control-Allow-Origin', $origin);
    }
}
