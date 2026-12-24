<?php

declare(strict_types=1);

namespace PlaceShare;

final class Request
{
    private const MAX_BODY = 10_000;

    /** @param array<string, mixed> $query */
    public function __construct(
        public readonly string $method,
        public readonly string $path,
        public readonly array $query = [],
        public readonly string $body = '',
        public readonly string $contentType = '',
        public readonly string $csrfToken = '',
        public readonly string $ip = '',
    ) {
    }

    public static function fromGlobals(): self
    {
        $path = (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
        return new self(
            method: $_SERVER['REQUEST_METHOD'],
            path: preg_replace('~^.*?/api(/index\.php)?(?=/|$)~', '', $path),
            query: $_GET,
            body: (string) file_get_contents('php://input', length: self::MAX_BODY + 1),
            contentType: $_SERVER['CONTENT_TYPE'] ?? '',
            csrfToken: $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '',
            ip: $_SERVER['REMOTE_ADDR'] ?? '',
        );
    }

    /**
     * Reads named values from the JSON body and checks their types.
     *
     * @param array<string, 'string'|'integer'> $wanted
     * @return array<string, string|int>
     */
    public function json(array $wanted): array
    {
        if (!str_starts_with(strtolower($this->contentType), 'application/json')) {
            throw new ApiError(415, 'not_json', 'Send the data as JSON.');
        }
        if (strlen($this->body) > self::MAX_BODY) {
            throw new ApiError(413, 'too_large', 'That is too much data.');
        }
        $data = json_decode($this->body, true);
        if (!is_array($data)) {
            throw new ApiError(400, 'bad_json', 'We could not read that JSON.');
        }

        $values = [];
        $wrong = [];
        foreach ($wanted as $name => $type) {
            $values[$name] = $data[$name] ?? null;
            if (gettype($values[$name]) !== $type) {
                $wrong[$name] = $type === 'integer' ? 'This has to be a whole number.' : 'This has to be text.';
            }
        }
        return $wrong ? throw ApiError::invalid('Some values are missing or wrong.', $wrong) : $values;
    }
}
