<?php

declare(strict_types=1);

namespace PlaceShare;

use Closure;

/** Who is signed in, and the CSRF token that belongs to this browser. */
final class Session
{
    /**
     * @param array<string, mixed> $data  $_SESSION, or a plain array in the tests
     * @param Closure              $newId gives the session a new id
     */
    public function __construct(private array &$data, private readonly Closure $newId)
    {
        $this->data['csrf'] ??= self::newToken();
    }

    public static function start(string $folder, bool $https): self
    {
        Database::makeFolder($folder);
        session_name('placeshare');
        session_start([
            'save_path' => $folder,
            'use_strict_mode' => true,
            'use_only_cookies' => true,
            'cookie_httponly' => true,
            'cookie_samesite' => 'Lax',
            'cookie_secure' => $https,
            'cache_limiter' => '',
            'gc_maxlifetime' => 8 * 60 * 60,
            'gc_probability' => 1,
            'gc_divisor' => 100,
        ]);
        return new self($_SESSION, static fn () => session_regenerate_id(true));
    }

    public function userId(): ?int
    {
        return $this->data['user_id'] ?? null;
    }

    public function csrfToken(): string
    {
        return $this->data['csrf'];
    }

    /** A new id, so an id somebody planted before the sign-in is worth nothing after it. */
    public function signIn(int $userId): void
    {
        ($this->newId)();
        $this->data = ['user_id' => $userId, 'csrf' => self::newToken()];
    }

    public function signOut(): void
    {
        ($this->newId)();
        $this->data = ['csrf' => self::newToken()];
    }

    private static function newToken(): string
    {
        return bin2hex(random_bytes(32));
    }
}
