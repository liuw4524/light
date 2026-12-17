<?php

namespace App\Rules;

use Closure;
use DateTime;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * 出生/离开时间：四位年份，或 YYYY-MM-DD。
 */
class YearOrDate implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $label = match ($attribute) {
            'born' => '出生时间',
            'passed' => '离开时间',
            default => '时间',
        };

        if (! is_string($value)) {
            $fail($label.'格式不正确。');

            return;
        }

        if (preg_match('/^\d{4}$/', $value) === 1) {
            $year = (int) $value;
            if ($year < 1900 || $year > 2100) {
                $fail($label.'的年份需要在 1900 到 2100 之间。');
            }

            return;
        }

        $date = DateTime::createFromFormat('!Y-m-d', $value);
        $errors = DateTime::getLastErrors();
        $invalid = $date === false
            || $date->format('Y-m-d') !== $value
            || (is_array($errors) && (($errors['warning_count'] ?? 0) > 0 || ($errors['error_count'] ?? 0) > 0));

        if ($invalid) {
            $fail($label.'请填写年份或日期，例如 2018 或 2018-05-01。');
        }
    }
}
