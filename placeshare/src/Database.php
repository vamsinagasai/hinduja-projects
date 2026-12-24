<?php

declare(strict_types=1);

namespace PlaceShare;

use Closure;
use DateTimeImmutable;
use PDO;
use PDOException;
use Throwable;

final class Database
{
    private const SCHEMA_VERSION = 1;

    /** Opens the database file. A new file gets its tables and sample data first. */
    public static function open(string $file, DateTimeImmutable $now): PDO
    {
        self::makeFolder(dirname($file));
        $db = new PDO('sqlite:' . $file, options: [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            // Seconds to wait for another writer before giving up.
            PDO::ATTR_TIMEOUT => 5,
        ]);
        $db->exec('PRAGMA foreign_keys = ON');

        if (self::version($db) < self::SCHEMA_VERSION) {
            self::create($db, $now);
        }
        return $db;
    }

    public static function makeFolder(string $folder): void
    {
        // The second is_dir covers another request creating it at the same moment.
        if (!is_dir($folder) && !@mkdir($folder, 0770, true) && !is_dir($folder)) {
            throw new \RuntimeException("Cannot create the folder $folder");
        }
    }

    /**
     * Runs $work in one transaction: all of it is saved, or none of it.
     *
     * BEGIN IMMEDIATE takes the write lock at the start, so whatever $work reads
     * is still true when it writes. PDO::beginTransaction would take it later.
     */
    public static function transaction(PDO $db, Closure $work): mixed
    {
        $db->exec('BEGIN IMMEDIATE');
        try {
            $result = $work();
            $db->exec('COMMIT');
            return $result;
        } catch (Throwable $error) {
            $db->exec('ROLLBACK');
            throw $error;
        }
    }

    /** True when $error says a UNIQUE or PRIMARY KEY rule on $column was broken. */
    public static function isDuplicate(PDOException $error, string $column): bool
    {
        $message = $error->errorInfo[2] ?? '';
        return str_starts_with($message, 'UNIQUE constraint failed') && str_contains($message, $column);
    }

    private static function version(PDO $db): int
    {
        return (int) $db->query('PRAGMA user_version')->fetchColumn();
    }

    private static function create(PDO $db, DateTimeImmutable $now): void
    {
        self::transaction($db, static function () use ($db, $now): void {
            // Another request may have finished this while we waited for the lock.
            if (self::version($db) >= self::SCHEMA_VERSION) {
                return;
            }
            $folder = dirname(__DIR__) . '/database';
            $db->exec(file_get_contents("$folder/schema.sql"));
            (require "$folder/seed.php")($db, $now);
            $db->exec('PRAGMA user_version = ' . self::SCHEMA_VERSION);
        });
    }
}
