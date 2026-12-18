<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ClaimMemorialRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'edit_key' => ['required', 'string', 'max:200'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'edit_key.required' => '请填写编辑密钥。',
            'edit_key.string' => '请填写编辑密钥。',
            'edit_key.max' => '编辑密钥不正确。',
        ];
    }
}
