<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreMemorialPhotoRequest extends FormRequest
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
            'photo' => [
                'required',
                'file',
                'mimes:jpeg,jpg,png,webp',
                'mimetypes:image/jpeg,image/png,image/webp',
                'max:5120',
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'photo.required' => '请选择要上传的照片。',
            'photo.file' => '请上传照片文件。',
            'photo.mimes' => '照片只支持 jpeg、png 或 webp。',
            'photo.mimetypes' => '照片只支持 jpeg、png 或 webp。',
            'photo.max' => '照片不能超过 5MB。',
            'photo.uploaded' => '照片没有上传成功。请确认文件不超过 5MB，并且是 jpeg、png 或 webp。',
        ];
    }
}
