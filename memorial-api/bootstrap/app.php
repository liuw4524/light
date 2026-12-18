<?php

use App\Http\Middleware\ReadableJson;
use App\Http\Middleware\ResolveAccount;
use App\Models\Memorial;
use App\Services\InvalidPhotoException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'account' => ResolveAccount::class,
        ]);
        $middleware->api(append: [
            ReadableJson::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->render(function (ValidationException $exception, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            $errors = $exception->errors();
            $message = collect($errors)->flatten()->first();

            return response()->json([
                'message' => is_string($message) && $message !== '' ? $message : '提交的内容有误。',
                'errors' => $errors,
            ], 422);
        });

        $exceptions->render(function (InvalidPhotoException $exception, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return response()->json([
                'message' => $exception->getMessage(),
            ], 422);
        });

        $exceptions->render(function (NotFoundHttpException $exception, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            $message = $exception->getMessage();
            if ($message !== '' && preg_match('/\p{Han}/u', $message) === 1) {
                return response()->json(['message' => $message], 404);
            }

            $previous = $exception->getPrevious();
            if ($previous instanceof ModelNotFoundException && $previous->getModel() === Memorial::class) {
                return response()->json(['message' => '没有找到这份纪念。'], 404);
            }

            return response()->json(['message' => '没有找到对应的内容。'], 404);
        });
    })->create();
