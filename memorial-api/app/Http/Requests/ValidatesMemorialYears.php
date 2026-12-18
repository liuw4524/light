<?php

namespace App\Http\Requests;

use App\Models\Memorial;
use App\Rules\YearOrder;
use Illuminate\Validation\Validator;

trait ValidatesMemorialYears
{
    protected function appendYearOrder(Validator $validator, ?Memorial $current = null): void
    {
        $validator->after(function (Validator $validator) use ($current): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            if (! $this->exists('born') && ! $this->exists('passed')) {
                return;
            }

            $born = $this->exists('born') ? $this->input('born') : $current?->born;
            $passed = $this->exists('passed') ? $this->input('passed') : $current?->passed;

            if (YearOrder::passedBeforeBorn($born, $passed)) {
                $validator->errors()->add('passed', '离世年份不能早于出生年份。');
            }
        });
    }
}
