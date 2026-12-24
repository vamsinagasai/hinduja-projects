<?php

declare(strict_types=1);

return [
    'a booking holds every hour in its range' => function (): void {
        $db = freshDatabase();
        $booking = bookings($db)->book(person($db, 'Lena'), desk($db, 'A1'), TOMORROW, 9, 12);
        same(['A1', 'Banyan House', 9, 12, true], [$booking['desk'], $booking['space'], $booking['start_hour'], $booking['end_hour'], $booking['can_cancel']]);
        same(1, preg_match('/^[A-Z2-9]{6}$/', $booking['code']), 'code format');
        same([9, 10, 11], $db->query('SELECT hour FROM booking_hours ORDER BY hour')->fetchAll(PDO::FETCH_COLUMN));
    },

    'ranges that overlap in any way are refused' => function (): void {
        $db = freshDatabase();
        $desk = desk($db, 'A1');
        bookings($db)->book(person($db, 'Lena'), $desk, TOMORROW, 11, 14);
        $other = person($db, 'Sam');
        $overlaps = ['same' => [11, 14], 'starts inside' => [13, 16], 'ends inside' => [9, 12], 'around it' => [10, 15], 'within it' => [12, 13]];
        foreach ($overlaps as [$start, $end]) {
            refused(409, 'desk_taken', fn () => bookings($db)->book($other, $desk, TOMORROW, $start, $end));
        }
        same(1, countRows($db, 'bookings'), 'bookings');
        same(3, countRows($db, 'booking_hours'), 'held hours');
    },

    'back to back bookings are fine' => function (): void {
        $db = freshDatabase();
        $desk = desk($db, 'A1');
        $other = person($db, 'Sam');
        bookings($db)->book(person($db, 'Lena'), $desk, TOMORROW, 11, 14);
        bookings($db)->book($other, $desk, TOMORROW, 9, 11);
        bookings($db)->book($other, $desk, TOMORROW, 14, 16);
        same(3, countRows($db, 'bookings'), 'bookings');
    },

    'the same hours on another desk or another day are fine' => function (): void {
        $db = freshDatabase();
        $lena = person($db, 'Lena');
        bookings($db)->book($lena, desk($db, 'A1'), TOMORROW, 11, 14);
        bookings($db)->book($lena, desk($db, 'A1'), '2030-01-09', 11, 14);
        bookings($db)->book(person($db, 'Sam'), desk($db, 'A2'), TOMORROW, 11, 14);
        same(3, countRows($db, 'bookings'), 'bookings');
    },

    'one person cannot hold two desks at once, even in two spaces' => function (): void {
        $db = freshDatabase();
        $lena = person($db, 'Lena');
        bookings($db)->book($lena, desk($db, 'A1'), TOMORROW, 11, 14);
        refused(409, 'already_booked', fn () => bookings($db)->book($lena, desk($db, 'B2'), TOMORROW, 13, 15));
        same(1, countRows($db, 'bookings'), 'bookings');
    },

    'the table itself refuses a second row for a desk and hour' => function (): void {
        $db = freshDatabase();
        $desk = desk($db, 'A1');
        $booking = bookings($db)->book(person($db, 'Lena'), $desk, TOMORROW, 11, 12);
        $sam = person($db, 'Sam');
        try {
            $db->exec("INSERT INTO booking_hours VALUES ($desk, '" . TOMORROW . "', 11, $sam, {$booking['id']})");
        } catch (PDOException $error) {
            same(true, PlaceShare\Database::isDuplicate($error, 'booking_hours.desk_id'), 'primary key broken');
            return;
        }
        throw new RuntimeException('the row was accepted');
    },

    'hours that already started cannot be booked' => function (): void {
        $db = freshDatabase();
        $lena = person($db, 'Lena');
        $desk = desk($db, 'A1');
        refused(422, 'in_the_past', fn () => bookings($db)->book($lena, $desk, TODAY, 10, 12));
        refused(422, 'invalid', fn () => bookings($db)->book($lena, $desk, '2030-01-06', 12, 13));
        bookings($db)->book($lena, $desk, TODAY, 11, 12);
        bookings($db, '2030-01-07 14:00:00')->book($lena, $desk, TODAY, 14, 15);
    },

    'only the next 14 days can be booked' => function (): void {
        $db = freshDatabase();
        $lena = person($db, 'Lena');
        $desk = desk($db, 'A1');
        bookings($db)->book($lena, $desk, '2030-01-20', 9, 10);
        foreach (['2030-01-21', '2030-1-8', '2030-02-31', 'tomorrow', ''] as $day) {
            refused(422, 'invalid', fn () => bookings($db)->book($lena, $desk, $day, 9, 10));
        }
    },

    'the range has to make sense and fit the opening hours' => function (): void {
        $db = freshDatabase();
        $lena = person($db, 'Lena');
        $desk = desk($db, 'B1'); // Paper Boat: 9 to 18
        foreach ([[12, 12], [14, 12], [8, 10], [17, 19]] as [$start, $end]) {
            refused(422, 'invalid', fn () => bookings($db)->book($lena, $desk, TOMORROW, $start, $end));
        }
        refused(404, 'not_found', fn () => bookings($db)->book($lena, 9999, TOMORROW, 9, 10));
        bookings($db)->book($lena, $desk, TOMORROW, 9, 18);
    },

    'cancelling frees the desk and keeps the history' => function (): void {
        $db = freshDatabase();
        $lena = person($db, 'Lena');
        $desk = desk($db, 'A1');
        $booking = bookings($db)->book($lena, $desk, TOMORROW, 11, 14);
        same(true, bookings($db)->cancel($lena, $booking['id'])['cancelled']);
        same(0, countRows($db, 'booking_hours'), 'held hours');
        refused(409, 'already_cancelled', fn () => bookings($db)->cancel($lena, $booking['id']));
        bookings($db)->book(person($db, 'Sam'), $desk, TOMORROW, 11, 14);

        $list = bookings($db)->listFor($lena);
        same([[], [$booking['id']]], [$list['upcoming'], array_column($list['earlier'], 'id')]);
    },

    'you can only cancel your own bookings, and only before they start' => function (): void {
        $db = freshDatabase();
        $lena = person($db, 'Lena');
        $booking = bookings($db)->book($lena, desk($db, 'A1'), TOMORROW, 11, 14);
        refused(404, 'not_found', fn () => bookings($db)->cancel(person($db, 'Sam'), $booking['id']));
        refused(409, 'already_started', fn () => bookings($db, '2030-01-08 11:01:00')->cancel($lena, $booking['id']));
        same(3, countRows($db, 'booking_hours'), 'held hours');
    },

    'a booking moves to earlier when its last hour is over' => function (): void {
        $db = freshDatabase();
        $lena = person($db, 'Lena');
        bookings($db)->book($lena, desk($db, 'A1'), TOMORROW, 11, 14);
        same(1, count(bookings($db, '2030-01-08 13:59:00')->listFor($lena)['upcoming']), 'upcoming at 13:59');
        same(1, count(bookings($db, '2030-01-08 14:00:00')->listFor($lena)['earlier']), 'earlier at 14:00');
    },

    'the sample data follows the same rules' => function (): void {
        $db = PlaceShare\Database::open(temporaryFile(), at());
        same(3, countRows($db, 'spaces'), 'spaces');
        same(12 * 14, countRows($db, 'bookings'), 'sample bookings');
        $outside = $db->query('SELECT COUNT(*) FROM bookings b JOIN desks d ON d.id = b.desk_id JOIN spaces s ON s.id = d.space_id
                                WHERE b.start_hour < s.opens OR b.end_hour > s.closes')->fetchColumn();
        same(0, $outside, 'bookings outside opening hours');
    },
];
