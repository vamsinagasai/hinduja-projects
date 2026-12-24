<?php

declare(strict_types=1);

namespace PlaceShare;

use RuntimeException;

/** A problem the visitor can be told about. Everything else becomes a plain 500. */
final class ApiError extends RuntimeException
{
    /**
     * @param array<string, string> $fields  messages for single form fields
     * @param array<string, string> $headers extra response headers
     */
    public function __construct(
        public readonly int $status,
        public readonly string $errorCode,
        string $message,
        public readonly array $fields = [],
        public readonly array $headers = [],
    ) {
        parent::__construct($message);
    }

    /** @param array<string, string> $fields */
    public static function invalid(string $message, array $fields = []): self
    {
        return new self(422, 'invalid', $message, $fields);
    }

    public static function notFound(string $message = 'There is nothing at this address.'): self
    {
        return new self(404, 'not_found', $message);
    }
}
