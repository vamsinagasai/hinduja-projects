<?php

declare(strict_types=1);

use PlaceShare\Accounts;
use PlaceShare\Api;
use PlaceShare\ApiError;
use PlaceShare\Bookings;
use PlaceShare\Database;
use PlaceShare\Request;
use PlaceShare\Response;
use PlaceShare\Session;

/** Monday 7 January 2030, 10:20 in the morning. Every test runs at this moment unless it says otherwise. */
const NOW = '2030-01-07 10:20:00';
const TODAY = '2030-01-07';
const TOMORROW = '2030-01-08';

function at(string $time = NOW): DateTimeImmutable
{
    return new DateTimeImmutable($time);
}

/** The path of a database file that is deleted when the tests end. */
function temporaryFile(): string
{
    $file = tempnam(sys_get_temp_dir(), 'placeshare');
    register_shutdown_function(static fn () => @unlink($file));
    return $file;
}

/** A seeded database with the sample bookings taken out, so every desk is free. */
function freshDatabase(?string $file = null): PDO
{
    $db = Database::open($file ?? temporaryFile(), at());
    $db->exec('DELETE FROM bookings');
    return $db;
}

function person(PDO $db, string $name): int
{
    // Straight into the table: hashing a password for every test would be slow.
    $db->prepare("INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, '!', '')")
        ->execute([$name, strtolower($name) . '.test@example.com']);
    return (int) $db->lastInsertId();
}

function desk(PDO $db, string $label): int
{
    $query = $db->prepare('SELECT id FROM desks WHERE label = ?');
    $query->execute([$label]);
    return $query->fetchColumn();
}

function bookings(PDO $db, string $now = NOW): Bookings
{
    return new Bookings($db, at($now));
}

function accounts(PDO $db, string $now = NOW): Accounts
{
    return new Accounts($db, at($now));
}

function countRows(PDO $db, string $table): int
{
    return $db->query("SELECT COUNT(*) FROM $table")->fetchColumn();
}

function same(mixed $expected, mixed $actual, string $what = 'value'): void
{
    if ($expected !== $actual) {
        throw new RuntimeException("$what: expected " . json_encode($expected) . ', got ' . json_encode($actual));
    }
}

/** Expects $body to be refused with this status and error code. */
function refused(int $status, string $code, Closure $body): ApiError
{
    try {
        $body();
    } catch (ApiError $error) {
        same([$status, $code], [$error->status, $error->errorCode], 'refusal');
        return $error;
    }
    throw new RuntimeException("expected a $status $code, but it was allowed");
}

/** One browser: it keeps its own session and sends the CSRF token by itself. */
final class Browser
{
    public array $session = [];
    public int $newIds = 0;

    public function __construct(private readonly PDO $db, private readonly string $now = NOW)
    {
    }

    public function send(string $method, string $path, ?array $json = null, array $query = [], ?string $csrf = null): Response
    {
        $session = new Session($this->session, function (): void {
            $this->newIds++;
        });
        return (new Api($this->db, $session, at($this->now)))->handle(new Request(
            method: $method,
            path: $path,
            query: $query,
            body: $json === null ? '' : json_encode($json),
            contentType: $json === null ? '' : 'application/json',
            csrfToken: $csrf ?? $session->csrfToken(),
            ip: '127.0.0.1',
        ));
    }

    public function signUp(string $name): Response
    {
        return $this->send('POST', '/users', [
            'name' => $name,
            'email' => strtolower($name) . '.test@example.com',
            'password' => 'correct horse',
        ]);
    }
}
