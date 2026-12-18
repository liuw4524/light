<?php

namespace App\Rules;

/**
 * 离世年份不能早于出生年份。只比较年份，日期里的月日不单独拦。
 */
final class YearOrder
{
    public static function passedBeforeBorn(mixed $born, mixed $passed): bool
    {
        $bornYear = self::year($born);
        $passedYear = self::year($passed);
        if ($bornYear === null || $passedYear === null) {
            return false;
        }

        return $passedYear < $bornYear;
    }

    private static function year(mixed $value): ?int
    {
        if (! is_string($value) || preg_match('/^(\d{4})/', $value, $matches) !== 1) {
            return null;
        }

        return (int) $matches[1];
    }
}
