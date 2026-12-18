<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'kind',
    'author',
    'text',
    'visitor_id',
])]
class Tribute extends Model
{
    /**
     * @return BelongsTo<Memorial, $this>
     */
    public function memorial(): BelongsTo
    {
        return $this->belongsTo(Memorial::class);
    }
}
