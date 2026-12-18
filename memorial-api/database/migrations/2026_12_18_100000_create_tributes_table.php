<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * 蜡烛、鲜花和留言跟纪念一起留下。
     * 没有到期时间，也不做软删除：停付不能清掉已经留下的祭奠。
     * 主人用编辑密钥删除整份纪念时，这些记录才跟着移除。
     */
    public function up(): void
    {
        Schema::create('tributes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('memorial_id')->constrained('memorials')->cascadeOnDelete();
            $table->string('kind', 16);
            $table->string('author', 40);
            $table->string('text', 200)->nullable();
            $table->string('visitor_id', 64)->nullable();
            $table->timestamps();

            $table->index(['memorial_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tributes');
    }
};
