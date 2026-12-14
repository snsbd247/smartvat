<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Modules\Organization\Models\Company;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Spatie\Permission\PermissionRegistrar;

/**
 * First-run setup for a clean install: creates (or reuses) a company and a
 * super-admin for it. The password is generated and printed once — nothing is
 * hard-coded, so no shared default password ever reaches a server.
 */
class CreateAdmin extends Command
{
    protected $signature = 'erp:create-admin
        {email : Super-admin email}
        {--name=System Administrator : Display name}
        {--company=MAIN : Company code}
        {--company-name= : Company name (used when the company is created)}
        {--password= : Password to set (generated when omitted)}';

    protected $description = 'Create a company and a super-admin for a clean install';

    public function handle(): int
    {
        $email = (string) $this->argument('email');
        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $this->error('Give a valid email address.');

            return self::FAILURE;
        }
        $password = (string) ($this->option('password') ?: Str::password(16));
        if (strlen($password) < 8) {
            $this->error('The password must have at least 8 characters.');

            return self::FAILURE;
        }

        $code = strtoupper((string) $this->option('company'));
        $company = Company::firstOrCreate(
            ['code' => $code],
            ['name' => $this->option('company-name') ?: $code, 'base_currency' => 'BDT', 'country' => 'BD', 'status' => 'active'],
        );

        $user = User::firstOrNew(['email' => $email]);
        $user->forceFill([
            'name' => $user->name ?: (string) $this->option('name'),
            'password' => Hash::make($password),
            'status' => 'active',
        ])->save();

        $company->users()->syncWithoutDetaching([$user->id => ['is_default' => true]]);
        app(PermissionRegistrar::class)->setPermissionsTeamId($company->id);
        $user->assignRole('super-admin');

        $this->info("Super-admin {$email} can now sign in to company {$company->code}.");
        if (! $this->option('password')) {
            $this->warn("Generated password (shown once): {$password}");
        }

        return self::SUCCESS;
    }
}
