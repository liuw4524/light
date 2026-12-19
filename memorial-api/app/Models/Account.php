<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['identity', 'display_name'])]
class Account extends Model
{
    /**
     * @return HasMany<Memorial, $this>
     */
    public function memorials(): HasMany
    {
        return $this->hasMany(Memorial::class);
    }

    /**
     * @return HasMany<AccountToken, $this>
     */
    public function tokens(): HasMany
    {
        return $this->hasMany(AccountToken::class);
    }
}
