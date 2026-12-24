<?php

declare(strict_types=1);

use PlaceShare\Database;

/** Starts one PHP process per [user, desk] and returns what each of them printed, sorted. */
function race(string $file, array $entries): array
{
    $startAt = (string) (microtime(true) + 1.5);
    $running = [];
    foreach ($entries as [$userId, $deskId]) {
        $command = [PHP_BINARY ?: 'php', __DIR__ . '/race_worker.php', $file, (string) $userId, (string) $deskId, $startAt];
        $process = proc_open($command, [1 => ['pipe', 'w']], $pipes);
        $running[] = [$process, $pipes[1]];
    }
    $results = [];
    foreach ($running as [$process, $output]) {
        $results[] = trim(stream_get_contents($output));
        proc_close($process);
    }
    sort($results);
    return $results;
}

return [
    'six people race for one desk in six processes: one gets it' => function (): void {
        $file = temporaryFile();
        $db = freshDatabase($file);
        $desk = desk($db, 'A1');
        $entries = array_map(fn (string $name): array => [person($db, $name), $desk], ['Lena', 'Sam', 'Mira', 'Jon', 'Uma', 'Ali']);
        same(['booked', ...array_fill(0, 5, 'desk_taken')], race($file, $entries), 'results');
        same(1, countRows($db, 'bookings'), 'bookings');
        same(9, countRows($db, 'booking_hours'), 'held hours');
    },

    'one person books three desks at the same moment: one works' => function (): void {
        $file = temporaryFile();
        $db = freshDatabase($file);
        $lena = person($db, 'Lena');
        $entries = array_map(fn (string $label): array => [$lena, desk($db, $label)], ['A1', 'A2', 'B1']);
        same(['already_booked', 'already_booked', 'booked'], race($file, $entries), 'results');
        same(1, countRows($db, 'bookings'), 'bookings');
    },

    'losing half way through leaves nothing behind' => function (): void {
        // Two open connections, one after the other. Sam gets 9 and 10 in his own
        // transaction and only then runs into the hour Lena holds.
        $file = temporaryFile();
        $first = freshDatabase($file);
        $second = Database::open($file, at());
        $desk = desk($first, 'A1');
        $sam = person($first, 'Sam');
        bookings($first)->book(person($first, 'Lena'), $desk, TOMORROW, 11, 12);
        refused(409, 'desk_taken', fn () => bookings($second)->book($sam, $desk, TOMORROW, 9, 12));
        same([11], $second->query('SELECT hour FROM booking_hours')->fetchAll(PDO::FETCH_COLUMN), 'held hours');
        same(1, countRows($second, 'bookings'), 'bookings');
    },
];
