<?php

declare(strict_types=1);

namespace PlaceShare;

use DateTimeImmutable;
use PDO;
use PDOException;

final class Bookings
{
    public const DAYS_AHEAD = 14;

    // No 0/O, 1/I/L: people read these codes out loud.
    private const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    private const SELECT = 'SELECT b.id, b.code, b.day, b.start_hour, b.end_hour, b.cancelled_at,
                                   d.label AS desk, d.perk, s.name AS space
                              FROM bookings b
                              JOIN desks d ON d.id = b.desk_id
                              JOIN spaces s ON s.id = d.space_id';

    public function __construct(private readonly PDO $db, private readonly DateTimeImmutable $now)
    {
    }

    /** @return list<string> today and the days after it that can be booked */
    public static function openDays(DateTimeImmutable $now): array
    {
        return array_map(
            static fn (int $offset): string => $now->modify("+$offset days")->format('Y-m-d'),
            range(0, self::DAYS_AHEAD - 1),
        );
    }

    /** The first hour of $day that has not started yet. 24 means the day is over. */
    public static function firstHour(DateTimeImmutable $now, string $day): int
    {
        if ($day !== $now->format('Y-m-d')) {
            return $day > $now->format('Y-m-d') ? 0 : 24;
        }
        $onTheHour = $now->format('i:s') === '00:00';
        return (int) $now->format('G') + ($onTheHour ? 0 : 1);
    }

    public function book(int $userId, int $deskId, string $day, int $start, int $end): array
    {
        $this->check($deskId, $day, $start, $end);

        // There is no "is it free?" query here. Between that query and the insert
        // somebody else could book, so the constraints in the table decide.
        try {
            $id = Database::transaction(
                $this->db,
                fn (): int => self::insert($this->db, $userId, $deskId, $day, $start, $end, $this->now),
            );
        } catch (PDOException $error) {
            if (Database::isDuplicate($error, 'booking_hours.user_id')) {
                throw new ApiError(409, 'already_booked', 'You already have a desk for part of that time. Pick another time, or cancel the other booking first.');
            }
            if (Database::isDuplicate($error, 'booking_hours.desk_id')) {
                throw new ApiError(409, 'desk_taken', 'Somebody just booked this desk for part of that time. Pick another desk or time.');
            }
            throw $error;
        }
        return $this->find($userId, $id);
    }

    /** Adds the booking and one row per hour. Call it inside a transaction. */
    public static function insert(PDO $db, int $userId, int $deskId, string $day, int $start, int $end, DateTimeImmutable $now): int
    {
        $db->prepare(
            'INSERT INTO bookings (code, user_id, desk_id, day, start_hour, end_hour, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([self::newCode($db), $userId, $deskId, $day, $start, $end, $now->format(DATE_ATOM)]);
        $id = (int) $db->lastInsertId();

        $holdHour = $db->prepare(
            'INSERT INTO booking_hours (desk_id, day, hour, user_id, booking_id) VALUES (?, ?, ?, ?, ?)'
        );
        for ($hour = $start; $hour < $end; $hour++) {
            $holdHour->execute([$deskId, $day, $hour, $userId, $id]);
        }
        return $id;
    }

    /** Bookings that are not over yet first, then the last 20 that are over or cancelled. */
    public function listFor(int $userId): array
    {
        $today = $this->now->format('Y-m-d');
        $hour = (int) $this->now->format('G');

        $upcoming = $this->db->prepare(self::SELECT . '
            WHERE b.user_id = ? AND b.cancelled_at IS NULL AND (b.day > ? OR (b.day = ? AND b.end_hour > ?))
            ORDER BY b.day, b.start_hour');
        $upcoming->execute([$userId, $today, $today, $hour]);

        $earlier = $this->db->prepare(self::SELECT . '
            WHERE b.user_id = ? AND (b.cancelled_at IS NOT NULL OR b.day < ? OR (b.day = ? AND b.end_hour <= ?))
            ORDER BY b.day DESC, b.start_hour DESC, b.id DESC LIMIT 20');
        $earlier->execute([$userId, $today, $today, $hour]);

        return [
            'upcoming' => array_map($this->present(...), $upcoming->fetchAll()),
            'earlier' => array_map($this->present(...), $earlier->fetchAll()),
        ];
    }

    public function cancel(int $userId, int $bookingId): array
    {
        return Database::transaction($this->db, function () use ($userId, $bookingId): array {
            $booking = $this->find($userId, $bookingId);
            if ($booking['cancelled']) {
                throw new ApiError(409, 'already_cancelled', 'This booking is already cancelled.');
            }
            if (!$booking['can_cancel']) {
                throw new ApiError(409, 'already_started', 'This booking has already started, so it cannot be cancelled.');
            }
            $this->db->prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ?')
                ->execute([$this->now->format(DATE_ATOM), $bookingId]);
            $this->db->prepare('DELETE FROM booking_hours WHERE booking_id = ?')->execute([$bookingId]);
            return $this->find($userId, $bookingId);
        });
    }

    private function find(int $userId, int $bookingId): array
    {
        $query = $this->db->prepare(self::SELECT . ' WHERE b.id = ? AND b.user_id = ?');
        $query->execute([$bookingId, $userId]);
        $row = $query->fetch();
        // Same answer for "not yours" and "does not exist", so ids cannot be probed.
        return $row ? $this->present($row) : throw ApiError::notFound('We could not find that booking.');
    }

    private function present(array $row): array
    {
        $row['cancelled'] = $row['cancelled_at'] !== null;
        $row['can_cancel'] = !$row['cancelled'] && $row['start_hour'] >= self::firstHour($this->now, $row['day']);
        unset($row['cancelled_at']);
        return $row;
    }

    private function check(int $deskId, string $day, int $start, int $end): void
    {
        if (!in_array($day, self::openDays($this->now), true)) {
            throw ApiError::invalid('Pick a day from today up to ' . (self::DAYS_AHEAD - 1) . ' days ahead.', ['day' => 'Pick another day.']);
        }

        $query = $this->db->prepare('SELECT s.opens, s.closes FROM desks d JOIN spaces s ON s.id = d.space_id WHERE d.id = ?');
        $query->execute([$deskId]);
        $space = $query->fetch() ?: throw ApiError::notFound('We do not know that desk.');

        if ($start >= $end) {
            throw ApiError::invalid('The end has to be after the start.', ['end_hour' => 'Pick a later end.']);
        }
        if ($start < $space['opens'] || $end > $space['closes']) {
            throw ApiError::invalid('The space is closed for part of that time.', ['start_hour' => 'Pick a time inside opening hours.']);
        }
        if ($start < self::firstHour($this->now, $day)) {
            throw new ApiError(422, 'in_the_past', 'That start time has already passed. Pick a later one.', ['start_hour' => 'Pick a later start.']);
        }
    }

    private static function newCode(PDO $db): string
    {
        $taken = $db->prepare('SELECT 1 FROM bookings WHERE code = ?');
        do {
            $code = '';
            for ($i = 0; $i < 6; $i++) {
                $code .= self::CODE_LETTERS[random_int(0, strlen(self::CODE_LETTERS) - 1)];
            }
            $taken->execute([$code]);
        } while ($taken->fetchColumn() !== false);
        return $code;
    }
}
