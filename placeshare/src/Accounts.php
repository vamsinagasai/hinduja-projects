<?php

declare(strict_types=1);

namespace PlaceShare;

use DateTimeImmutable;
use PDO;
use PDOException;

final class Accounts
{
    private const WINDOW_SECONDS = 15 * 60;
    private const TRIES_PER_EMAIL = 5;
    private const TRIES_PER_IP = 20;
    private const HASH_OPTIONS = ['cost' => 12];
    // The hash of a thrown-away random password, with the same cost as real ones.
    private const NOBODYS_HASH = '$2y$12$HtKarNrd40DeCURwlxRI7OFcO90a3xrrxHwRsPFSCa/Ne4qBWxCIC';

    public function __construct(private readonly PDO $db, private readonly DateTimeImmutable $now)
    {
    }

    public function find(int $id): ?array
    {
        $query = $this->db->prepare('SELECT id, name, email FROM users WHERE id = ?');
        $query->execute([$id]);
        return $query->fetch() ?: null;
    }

    public function signUp(string $name, string $email, string $password): array
    {
        $name = trim($name);
        $email = trim($email);

        $fields = [];
        if (!preg_match('/^[^\p{C}]{1,60}$/u', $name)) {
            $fields['name'] = 'Enter your name, up to 60 characters.';
        }
        if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $fields['email'] = 'Enter an email address, like asha@example.com.';
        }
        // bcrypt ignores everything after 72 bytes and cannot take a zero byte.
        if (strlen($password) < 8 || strlen($password) > 72 || str_contains($password, "\0")) {
            $fields['password'] = 'Use 8 to 72 characters.';
        }
        if ($fields) {
            throw ApiError::invalid('Please check the form.', $fields);
        }

        try {
            $this->db->prepare('INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)')
                ->execute([$name, $email, password_hash($password, PASSWORD_BCRYPT, self::HASH_OPTIONS), $this->now->format(DATE_ATOM)]);
        } catch (PDOException $error) {
            if (Database::isDuplicate($error, 'users.email')) {
                throw new ApiError(409, 'email_taken', 'This email already has an account.', ['email' => 'This email already has an account. Sign in instead.']);
            }
            throw $error;
        }
        return $this->find((int) $this->db->lastInsertId());
    }

    public function signIn(string $email, string $password, string $ip): array
    {
        $email = trim($email);
        $this->countAttempt($email, $ip);

        $query = $this->db->prepare('SELECT id, password_hash FROM users WHERE email = ?');
        $query->execute([$email]);
        $user = $query->fetch();

        // Unknown emails are checked against a hash too, so both answers take about as long.
        $correct = password_verify($password, $user['password_hash'] ?? self::NOBODYS_HASH);
        if (!$user || !$correct) {
            throw new ApiError(401, 'wrong_sign_in', 'That email and password do not match.');
        }

        $this->db->prepare('DELETE FROM sign_in_attempts WHERE email = ? AND ip = ?')->execute([$email, $ip]);
        return $this->find($user['id']);
    }

    /**
     * Counts the attempt before the password is checked, so many guesses sent at
     * the same moment cannot slip under the limit.
     */
    private function countAttempt(string $email, string $ip): void
    {
        $time = $this->now->getTimestamp();
        $allowed = Database::transaction($this->db, function () use ($email, $ip, $time): bool {
            $this->db->prepare('DELETE FROM sign_in_attempts WHERE attempted_at <= ?')->execute([$time - self::WINDOW_SECONDS]);

            $query = $this->db->prepare('SELECT COUNT(*) AS by_ip, COALESCE(SUM(email = ?), 0) AS by_email FROM sign_in_attempts WHERE ip = ?');
            $query->execute([$email, $ip]);
            $count = $query->fetch();
            if ($count['by_email'] >= self::TRIES_PER_EMAIL || $count['by_ip'] >= self::TRIES_PER_IP) {
                return false;
            }
            return $this->db->prepare('INSERT INTO sign_in_attempts (email, ip, attempted_at) VALUES (?, ?, ?)')
                ->execute([$email, $ip, $time]);
        });
        if (!$allowed) {
            throw new ApiError(
                429,
                'too_many_tries',
                'Too many tries. Wait 15 minutes and try again.',
                headers: ['Retry-After' => (string) self::WINDOW_SECONDS],
            );
        }
    }
}
