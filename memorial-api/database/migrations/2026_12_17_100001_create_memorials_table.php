<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * 纪念页长期保留。这里没有到期时间，也不做软删除：
     * 停付不能清掉纪念；主人用编辑密钥删除时才真正移除。
     */
    public function up(): void
    {
        Schema::create('memorials', function (Blueprint $table) {
            $table->id();
            $table->foreignId('floor_id')->constrained('floors')->restrictOnDelete();
            $table->unsignedInteger('niche');
            $table->string('handle')->unique();
            $table->string('pet_name');
            $table->string('species');
            $table->string('born', 10)->nullable();
            $table->string('passed', 10)->nullable();
            $table->text('message')->nullable();
            $table->string('sex', 16)->nullable();
            $table->string('owner_name')->nullable();
            $table->string('cc', 8)->nullable();
            $table->string('edit_key_hash', 64);
            $table->unsignedInteger('candles')->default(0);
            $table->unsignedInteger('flowers')->default(0);
            $table->boolean('has_photo')->default(false);
            $table->string('photo_path')->nullable();
            $table->unsignedInteger('photo_v')->default(0);
            $table->boolean('eternal')->default(false);
            $table->timestamps();

            $table->unique(['floor_id', 'niche']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('memorials');
    }
};
