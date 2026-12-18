<?php

namespace App\Http\Requests;

use App\Models\Memorial;
use App\Rules\YearOrDate;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateMemorialRequest extends FormRequest
{
    use ValidatesMemorialYears;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merged = [];

        foreach (['pet_name', 'species', 'owner_name', 'cc', 'born', 'passed', 'message', 'sex', 'photo_base64'] as $field) {
            $value = $this->input($field);
            if (is_string($value)) {
                $merged[$field] = trim($value);
            }
        }

        foreach (['born', 'passed', 'message', 'sex', 'owner_name', 'cc', 'photo_base64'] as $field) {
            if (! $this->exists($field)) {
                continue;
            }

            $value = $merged[$field] ?? $this->input($field);
            if ($value === '' || $value === null) {
                $merged[$field] = null;
            }
        }

        if (isset($merged['cc']) && is_string($merged['cc'])) {
            $merged['cc'] = strtoupper($merged['cc']);
        }

        if ($merged !== []) {
            $this->merge($merged);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'pet_name' => ['sometimes', 'required', 'string', 'max:20'],
            'species' => ['sometimes', 'required', 'string', 'max:20'],
            'born' => ['sometimes', 'nullable', 'string', new YearOrDate],
            'passed' => ['sometimes', 'nullable', 'string', new YearOrDate],
            'message' => ['sometimes', 'nullable', 'string', 'max:200'],
            'sex' => ['sometimes', 'nullable', 'string', 'max:16'],
            'owner_name' => ['sometimes', 'nullable', 'string', 'max:40'],
            'cc' => ['sometimes', 'nullable', 'string', 'regex:/^[A-Za-z]{2,8}$/'],
            'photo_base64' => ['sometimes', 'nullable', 'string', 'max:8000000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'pet_name.required' => '请填写宠物名字。',
            'pet_name.string' => '宠物名字格式不正确。',
            'pet_name.max' => '宠物名字不能超过 :max 个字。',
            'species.required' => '请填写物种。',
            'species.string' => '物种格式不正确。',
            'species.max' => '物种不能超过 :max 个字。',
            'message.max' => '想说的话不能超过 :max 个字。',
            'sex.max' => '性别不能超过 :max 个字。',
            'owner_name.max' => '主人名字不能超过 :max 个字。',
            'cc.regex' => '地区代码请用字母，例如 CN。',
            'photo_base64.string' => '照片内容无法识别，请上传 jpeg、png 或 webp。',
            'photo_base64.max' => '照片不能超过 5MB。',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $memorial = $this->route('memorial');
        $this->appendYearOrder($validator, $memorial instanceof Memorial ? $memorial : null);
    }
}
