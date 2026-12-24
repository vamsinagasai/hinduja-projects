<?php

declare(strict_types=1);

use PlaceShare\Bookings;

/**
 * Fills a new database with three made-up spaces and a few made-up neighbours,
 * so the floor plans are not empty on the first visit.
 */
return static function (PDO $db, DateTimeImmutable $now): void {
    // slug, name, about, opens, closes, desks as [label, perk, x, y]
    $spaces = [
        ['banyan-house', 'Banyan House', 'Big bright windows', 8, 20, [
            ['A1', 'window seat', 104, 188],
            ['A2', 'window seat', 236, 188],
            ['A3', 'window seat', 484, 188],
            ['A4', 'window seat', 616, 188],
            ['A5', 'next to the rug', 104, 318],
            ['A6', 'quiet corner', 104, 442],
            ['A7', 'next to the rug', 616, 318],
            ['A8', 'quiet corner', 616, 442],
        ]],
        ['paper-boat', 'Paper Boat', 'Calm room, sea view', 9, 18, [
            ['B1', 'sea view', 90, 188],
            ['B2', 'sea view', 222, 188],
            ['B3', 'sea view', 354, 188],
            ['B4', 'near the coffee', 620, 188],
            ['B5', 'shared table', 456, 318],
            ['B6', 'shared table', 588, 318],
            ['B7', 'shared table', 456, 442],
            ['B8', 'shared table', 588, 442],
        ]],
        ['ladder-loft', 'Ladder Loft', 'Small loft, many books', 10, 22, [
            ['C1', 'under the skylight', 352, 188],
            ['C2', 'under the skylight', 484, 188],
            ['C3', 'under the skylight', 616, 188],
            ['C4', 'next to the books', 104, 318],
            ['C5', 'quiet corner', 104, 442],
            ['C6', 'close to the cat', 616, 318],
            ['C7', 'quiet corner', 616, 442],
        ]],
    ];

    $addSpace = $db->prepare('INSERT INTO spaces (slug, name, about, opens, closes) VALUES (?, ?, ?, ?, ?)');
    $addDesk = $db->prepare('INSERT INTO desks (space_id, label, perk, x, y) VALUES (?, ?, ?, ?, ?)');
    $deskIds = [];
    foreach ($spaces as [$slug, $name, $about, $opens, $closes, $desks]) {
        $addSpace->execute([$slug, $name, $about, $opens, $closes]);
        $spaceId = (int) $db->lastInsertId();
        foreach ($desks as $desk) {
            $addDesk->execute([$spaceId, ...$desk]);
            $deskIds[$slug][] = (int) $db->lastInsertId();
        }
    }

    // "!" is not a valid password hash, so nobody can sign in as a neighbour.
    $addUser = $db->prepare("INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, '!', ?)");
    $neighbours = [];
    foreach (['Asha', 'Ravi', 'Meera', 'Kabir', 'Nila', 'Dev', 'Tara', 'Omar', 'Isha', 'Arjun', 'Zoya', 'Neel'] as $name) {
        $addUser->execute([$name, strtolower($name) . '@example.com', $now->format(DATE_ATOM)]);
        $neighbours[] = (int) $db->lastInsertId();
    }

    // Each neighbour books one desk a day. The steps only spread them around the
    // rooms: within a room they never put two neighbours on one desk.
    $hours = [[10, 13], [11, 16], [14, 18], [10, 17]];
    $slugs = array_keys($deskIds);
    foreach (Bookings::openDays($now) as $dayIndex => $day) {
        foreach ($neighbours as $i => $userId) {
            $desks = $deskIds[$slugs[$i % 3]];
            $seat = intdiv($i, 3);
            [$start, $end] = $hours[($seat + $dayIndex) % 4];
            Bookings::insert($db, $userId, $desks[($seat * 2 + $dayIndex) % count($desks)], $day, $start, $end, $now);
        }
    }
};
