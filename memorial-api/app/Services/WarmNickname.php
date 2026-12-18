<?php

namespace App\Services;

/**
 * 访客没留称呼时，给一条简短、温馨的中文昵称。
 */
final class WarmNickname
{
    public const GENERAL = [
        '路过的朋友',
        '想它的人',
        '记得它的人',
        '远远看着的人',
        '安静的访客',
        '送上心意的人',
    ];

    /**
     * @return list<string>
     */
    public static function pool(?string $species): array
    {
        $pool = self::GENERAL;
        $label = self::speciesLabel($species);
        if ($label !== null) {
            array_unshift($pool, '一只'.$label.'的朋友');
        }

        return $pool;
    }

    public function make(?string $species): string
    {
        $pool = self::pool($species);

        return $pool[random_int(0, count($pool) - 1)];
    }

    private static function speciesLabel(?string $species): ?string
    {
        $species = trim((string) $species);
        if ($species === '' || mb_strlen($species) > 6) {
            return null;
        }

        return match ($species) {
            '猫' => '小猫',
            '狗' => '小狗',
            default => $species,
        };
    }
}
