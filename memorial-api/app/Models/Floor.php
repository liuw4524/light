<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['number'])]
class Floor extends Model
{
    /**
     * @return HasMany<Memorial, $this>
     */
    public function memorials(): HasMany
    {
        return $this->hasMany(Memorial::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'number' => 'integer',
        ];
    }
}
