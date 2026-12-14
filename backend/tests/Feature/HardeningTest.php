<?php

it('adds security headers to responses', function () {
    $res = $this->get('/api/health');
    $res->assertOk();
    expect($res->headers->get('X-Content-Type-Options'))->toBe('nosniff');
    expect($res->headers->get('X-Frame-Options'))->toBe('DENY');
    expect($res->headers->get('Referrer-Policy'))->not->toBeNull();
});

it('rate-limits repeated login attempts', function () {
    $payload = ['login' => 'nobody@example.test', 'password' => 'wrong'];

    // 10 attempts are allowed (each fails validation 422), the 11th is throttled (429).
    for ($i = 0; $i < 10; $i++) {
        $this->postJson('/api/auth/login', $payload);
    }

    $this->postJson('/api/auth/login', $payload)->assertStatus(429);
});

it('expires API tokens after the configured lifetime', function () {
    $company = makeCompany('EXP');
    $user = makeUserInCompany($company, 'admin');
    $token = $user->createToken('web')->plainTextToken;
    $h = ['Authorization' => "Bearer {$token}", 'X-Company-Id' => (string) $company->id];

    $this->withHeaders($h)->getJson('/api/auth/me')->assertOk();
    $this->travel((int) config('sanctum.expiration') + 1)->minutes();
    app('auth')->forgetGuards();
    $this->withHeaders($h)->getJson('/api/auth/me')->assertUnauthorized();
});

it('creates a clean-install super-admin with a generated password', function () {
    $this->artisan('erp:create-admin', ['email' => 'owner@example.test', '--company' => 'main'])
        ->assertSuccessful();
    $user = \App\Models\User::where('email', 'owner@example.test')->first();
    expect($user)->not->toBeNull();
    expect(\App\Modules\Organization\Models\Company::where('code', 'MAIN')->exists())->toBeTrue();
    app(\Spatie\Permission\PermissionRegistrar::class)->setPermissionsTeamId(\App\Modules\Organization\Models\Company::where('code', 'MAIN')->value('id'));
    expect($user->fresh()->hasRole('super-admin'))->toBeTrue();
});
