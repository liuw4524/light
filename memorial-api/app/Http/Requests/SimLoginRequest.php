<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SimLoginRequest extends FormRequest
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
            'identity' => ['required', 'string', 'max:32'],
            'memorials' => ['sometimes', 'array', 'max:100'],
            'memorials.*.id' => ['required', 'integer', 'min:1'],
            'memorials.*.edit_key' => ['required', 'string', 'max:200'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'identity.required' => '请选择验收身份。',
            'identity.string' => '请选择验收身份。',
            'identity.max' => '请选择验收身份。',
            'memorials.array' => '本设备的纪念列表无法识别。',
            'memorials.max' => '一次最多合并 100 份纪念。',
            'memorials.*.id.required' => '本设备的纪念列表无法识别。',
            'memorials.*.id.integer' => '本设备的纪念列表无法识别。',
            'memorials.*.edit_key.required' => '请提供编辑密钥。',
            'memorials.*.edit_key.string' => '请提供编辑密钥。',
        ];
    }
}
