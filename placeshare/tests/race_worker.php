<?php

declare(strict_types=1);

// One person in the race: php race_worker.php <database> <user id> <desk id> <start at>

use PlaceShare\ApiError;
use PlaceShare\Database;

require dirname(__DIR__) . '/src/bootstrap.php';
require __DIR__ . '/helpers.php';

[, $file, $userId, $deskId, $startAt] = $argv;
$db = Database::open($file, at());

// Everybody waits for the same moment, so the bookings really collide.
usleep((int) max(0, ((float) $startAt - microtime(true)) * 1_000_000));
try {
    bookings($db)->book((int) $userId, (int) $deskId, TOMORROW, 9, 18);
    echo 'booked';
} catch (ApiError $error) {
    echo $error->errorCode;
}
