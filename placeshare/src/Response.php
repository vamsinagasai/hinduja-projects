<?php

declare(strict_types=1);

namespace PlaceShare;

final class Response
{
    /** @param array<string, string> $headers */
    public function __construct(
        public readonly int $status,
        public readonly array $body,
        public readonly array $headers = [],
    ) {
    }

    public static function error(ApiError $error): self
    {
        $body = ['code' => $error->errorCode, 'message' => $error->getMessage()];
        if ($error->fields) {
            $body['fields'] = $error->fields;
        }
        return new self($error->status, ['error' => $body], $error->headers);
    }

    public function send(): void
    {
        http_response_code($this->status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        foreach ($this->headers as $name => $value) {
            header("$name: $value");
        }
        echo json_encode($this->body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}
