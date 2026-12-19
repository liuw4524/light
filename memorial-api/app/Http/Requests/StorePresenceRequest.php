<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePresenceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $visitorId = $this->input('visitor_id');
        if (is_string($visitorId)) {
            $this->merge(['visitor_id' => trim($visitorId)]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'visitor_id' => ['required', 'string', 'regex:/^[A-Za-z0-9_-]{8,64}$/'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'visitor_id.required' => '缺少访客标识。',
            'visitor_id.regex' => '访客标识无法识别。',
        ];
    }
}
