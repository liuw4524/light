<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreTributeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merged = [];

        foreach (['kind', 'author', 'text', 'visitor_id'] as $field) {
            $value = $this->input($field);
            if (is_string($value)) {
                $merged[$field] = trim($value);
            }
        }

        foreach (['author', 'text', 'visitor_id'] as $field) {
            if (! array_key_exists($field, $merged) && ! $this->exists($field)) {
                continue;
            }

            $value = $merged[$field] ?? $this->input($field);
            if ($value === '' || $value === null) {
                $merged[$field] = null;
            }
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
            'kind' => ['required', 'string', 'in:candle,flower,message'],
            'author' => ['nullable', 'string', 'max:20'],
            'text' => ['nullable', 'string', 'max:200'],
            'visitor_id' => ['nullable', 'string', 'regex:/^[A-Za-z0-9_-]{8,64}$/'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'kind.required' => '请选择点烛、献花或留言。',
            'kind.in' => '请选择点烛、献花或留言。',
            'author.max' => '称呼不能超过 :max 个字。',
            'text.max' => '留言不能超过 :max 个字。',
            'visitor_id.regex' => '访客标识无法识别。',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($this->input('kind') !== 'message') {
                return;
            }

            $text = $this->input('text');
            if (! is_string($text) || trim($text) === '') {
                $validator->errors()->add('text', '请写下想说的话。');
            }
        });
    }
}
