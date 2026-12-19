<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'pet_name',
    'species',
    'born',
    'passed',
    'message',
    'sex',
    'owner_name',
    'cc',
])]
#[Hidden([
    'edit_key_hash',
    'photo_path',
])]
class Memorial extends Model
{
    /**
     * 数字路径优先按 id 查找，否则按唯一 handle。
     */
    public function resolveRouteBinding($value, $field = null)
    {
        if ($field !== null) {
            return parent::resolveRouteBinding($value, $field);
        }

        if (is_string($value) && preg_match('/^[1-9]\d*$/', $value) === 1) {
            $byId = static::query()->find($value);
            if ($byId !== null) {
                return $byId;
            }
        }

        return static::query()->where('handle', $value)->firstOrFail();
    }

    /**
     * @return BelongsTo<Floor, $this>
     */
    public function floor(): BelongsTo
    {
        return $this->belongsTo(Floor::class);
    }

    /**
     * @return HasMany<Tribute, $this>
     */
    public function tributes(): HasMany
    {
        return $this->hasMany(Tribute::class);
    }

    /**
     * @return BelongsTo<Account, $this>
     */
    public function account(): BelongsTo
    {
        return $this->belongsTo(Account::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'niche' => 'integer',
            'candles' => 'integer',
            'flowers' => 'integer',
            'has_photo' => 'boolean',
            'photo_v' => 'integer',
            'eternal' => 'boolean',
        ];
    }
}
