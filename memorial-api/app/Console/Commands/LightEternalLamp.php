<?php

namespace App\Console\Commands;

use App\Models\Memorial;
use Illuminate\Console\Command;

/**
 * 验收用模拟开关。不注册 HTTP 路由，普通访客页面上也没有入口。
 * 只把指定纪念的 eternal 标成常亮，不改蜡烛、鲜花、留言，也没有到期时间。
 */
class LightEternalLamp extends Command
{
    protected $signature = 'memorial:eternal {memorial : 纪念编号}';

    protected $description = '验收用：为指定的一只纪念开启长明灯。没有访客入口，也不会到期熄灭。';

    public function handle(): int
    {
        $raw = $this->argument('memorial');
        $memorial = $this->findMemorial(is_string($raw) ? $raw : '');

        if ($memorial === null) {
            $this->line('没有找到这只纪念，没有开启任何长明灯。');

            return self::FAILURE;
        }

        if ($memorial->eternal) {
            $this->line('「'.$memorial->pet_name.'」的长明灯已经亮着，仍保持常亮。');

            return self::SUCCESS;
        }

        $memorial->eternal = true;
        $memorial->save();

        $this->line('已为「'.$memorial->pet_name.'」开启长明灯。刷新页面后，只有这只纪念保持常亮。');

        return self::SUCCESS;
    }

    private function findMemorial(string $raw): ?Memorial
    {
        if (preg_match('/^[1-9]\d*$/', $raw) !== 1) {
            return null;
        }

        $found = Memorial::query()->find((int) $raw);

        return $found instanceof Memorial ? $found : null;
    }
}
