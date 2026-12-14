<?php

use App\Models\User;
use Illuminate\Support\Facades\Hash;

it('logs in with email and returns a token and companies', function () {
    $company = makeCompany('ACME');
    $user = User::factory()->create([
        'email' => 'jane@example.test',
        'username' => 'jane',
        'password' => Hash::make('secret123'),
        'status' => 'active',
    ]);
    $company->users()->attach($user->id, ['is_default' => true]);

    $response = $this->postJson('/api/auth/login', [
        'login' => 'jane@example.test',
        'password' => 'secret123',
    ]);

    $response->assertOk()
        ->assertJsonStructure(['user' => ['id', 'email'], 'companies'])
        ->assertJsonMissingPath('token')
        ->assertCookie('erp_token', null, false)
        ->assertJsonPath('companies.0.code', 'ACME');
});

it('logs in with username', function () {
    $user = User::factory()->create([
        'username' => 'johnny',
        'password' => Hash::make('secret123'),
        'status' => 'active',
    ]);

    $this->postJson('/api/auth/login', [
        'login' => 'johnny',
        'password' => 'secret123',
    ])->assertOk();
});

it('rejects wrong credentials', function () {
    User::factory()->create([
        'email' => 'jane@example.test',
        'password' => Hash::make('secret123'),
        'status' => 'active',
    ]);

    $this->postJson('/api/auth/login', [
        'login' => 'jane@example.test',
        'password' => 'wrong',
    ])->assertStatus(422);
});

it('rejects inactive accounts', function () {
    User::factory()->create([
        'email' => 'inactive@example.test',
        'password' => Hash::make('secret123'),
        'status' => 'inactive',
    ]);

    $this->postJson('/api/auth/login', [
        'login' => 'inactive@example.test',
        'password' => 'secret123',
    ])->assertStatus(422);
});

it('creates a user with an 8+ character password and links an existing user to a second company', function () {
    $a = makeCompany('UA');
    $b = makeCompany('UB');
    \Laravel\Sanctum\Sanctum::actingAs(makeUserInCompany($a, 'admin'));

    $this->withHeaders(['X-Company-Id' => (string) $a->id])
        ->postJson('/api/users', ['name' => 'Rina', 'email' => 'rina@example.test', 'password' => 'short', 'role' => 'viewer'])
        ->assertStatus(422);
    $this->withHeaders(['X-Company-Id' => (string) $a->id])
        ->postJson('/api/users', ['name' => 'Rina', 'email' => 'rina@example.test', 'password' => 'longenough', 'role' => 'viewer'])
        ->assertCreated();

    \Laravel\Sanctum\Sanctum::actingAs(makeUserInCompany($b, 'admin'));
    $this->withHeaders(['X-Company-Id' => (string) $b->id])
        ->postJson('/api/users', ['email' => 'rina@example.test', 'role' => 'admin'])
        ->assertOk()->assertJsonPath('linked', true);

    $rina = \App\Models\User::where('email', 'rina@example.test')->first();
    expect($rina->canAccessCompany($a->id))->toBeTrue();
    expect($rina->canAccessCompany($b->id))->toBeTrue();
    expect(\Illuminate\Support\Facades\Hash::check('longenough', $rina->password))->toBeTrue();
});

it('keeps the SPA token in an httpOnly cookie and honours it only from XHR', function () {
    $company = makeCompany('ACME');
    $user = User::factory()->create(['email' => 'c@example.test', 'password' => Hash::make('secret123'), 'status' => 'active']);
    $company->users()->attach($user->id, ['is_default' => true]);

    $res = $this->postJson('/api/auth/login', ['login' => 'c@example.test', 'password' => 'secret123'])->assertOk();
    $cookie = collect($res->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === 'erp_token');
    expect($cookie)->not->toBeNull()
        ->and($cookie->isHttpOnly())->toBeTrue()
        ->and($cookie->getSameSite())->toBe('strict');
    $token = $cookie->getValue();

    // Without the XHR header (e.g. a cross-site form) the cookie is ignored.
    $this->withCredentials()->withUnencryptedCookie('erp_token', $token)->getJson('/api/auth/me')->assertUnauthorized();
    $this->app['auth']->forgetGuards();

    $this->withCredentials()->withUnencryptedCookie('erp_token', $token)
        ->getJson('/api/auth/me', ['X-Requested-With' => 'XMLHttpRequest'])
        ->assertOk()->assertJsonPath('email', 'c@example.test');
    $this->app['auth']->forgetGuards();

    // Logout revokes the token and clears the cookie.
    $this->withCredentials()->withUnencryptedCookie('erp_token', $token)
        ->postJson('/api/auth/logout', [], ['X-Requested-With' => 'XMLHttpRequest'])
        ->assertOk()->assertCookieExpired('erp_token');
    expect($user->tokens()->count())->toBe(0);
});

it('returns the token in the body when an API client asks for it', function () {
    $user = User::factory()->create(['email' => 'api@example.test', 'password' => Hash::make('secret123'), 'status' => 'active']);

    $this->postJson('/api/auth/login', ['login' => 'api@example.test', 'password' => 'secret123', 'issue_token' => true])
        ->assertOk()->assertJsonStructure(['token']);
});
