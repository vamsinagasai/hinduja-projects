<?php

declare(strict_types=1);

function code(PlaceShare\Response $response): array
{
    return [$response->status, $response->body['error']['code'] ?? null];
}

return [
    'anybody can look at the spaces and the plan' => function (): void {
        $visitor = new Browser(freshDatabase());
        $spaces = $visitor->send('GET', '/spaces')->body;
        same([14, TODAY, '2030-01-20'], [count($spaces['days']), $spaces['days'][0], $spaces['days'][13]]);
        same(['banyan-house', 'paper-boat', 'ladder-loft'], array_column($spaces['spaces'], 'slug'));
        same(['first_hour' => 11, 'held' => []], $visitor->send('GET', '/spaces/paper-boat/plan', query: ['day' => TODAY])->body);
        same(0, $visitor->send('GET', '/spaces/paper-boat/plan', query: ['day' => TOMORROW])->body['first_hour']);
    },

    'the plan marks your hours and does not say who has the others' => function (): void {
        $db = freshDatabase();
        $lena = new Browser($db);
        $lena->signUp('Lena');
        $desk = desk($db, 'A1');
        $booked = $lena->send('POST', '/bookings', ['desk_id' => $desk, 'day' => TOMORROW, 'start_hour' => 9, 'end_hour' => 10]);
        same(201, $booked->status);
        $ask = fn (Browser $who): array => $who->send('GET', '/spaces/banyan-house/plan', query: ['day' => TOMORROW])->body['held'];
        same([['desk_id' => $desk, 'hour' => 9, 'yours' => true]], $ask($lena));
        same([['desk_id' => $desk, 'hour' => 9, 'yours' => false]], $ask(new Browser($db)));
    },

    'a taken desk answers 409 with a message for the visitor' => function (): void {
        $db = freshDatabase();
        [$lena, $sam] = [new Browser($db), new Browser($db)];
        $lena->signUp('Lena');
        $sam->signUp('Sam');
        $booking = ['desk_id' => desk($db, 'A1'), 'day' => TOMORROW, 'start_hour' => 9, 'end_hour' => 11];
        same(201, $lena->send('POST', '/bookings', $booking)->status);
        $refused = $sam->send('POST', '/bookings', $booking);
        same([409, 'desk_taken'], code($refused));
        same(true, str_contains($refused->body['error']['message'], 'Pick another desk or time'), 'friendly message');
    },

    'booking, listing and cancelling need a signed-in user' => function (): void {
        $visitor = new Browser(freshDatabase());
        same([401, 'sign_in_first'], code($visitor->send('POST', '/bookings', [])));
        same([401, 'sign_in_first'], code($visitor->send('GET', '/bookings')));
        same([401, 'sign_in_first'], code($visitor->send('DELETE', '/bookings/1')));
    },

    'a write without the right CSRF token changes nothing' => function (): void {
        $db = freshDatabase();
        $lena = new Browser($db);
        $lena->signUp('Lena');
        $booking = ['desk_id' => desk($db, 'A1'), 'day' => TOMORROW, 'start_hour' => 9, 'end_hour' => 11];
        same([403, 'csrf'], code($lena->send('POST', '/bookings', $booking, csrf: '')));
        same([403, 'csrf'], code($lena->send('POST', '/bookings', $booking, csrf: str_repeat('0', 64))));
        same([403, 'csrf'], code($lena->send('DELETE', '/session', csrf: '')));
        same(0, countRows($db, 'bookings'), 'bookings');
    },

    'signing in and out changes the session id and the CSRF token' => function (): void {
        $lena = new Browser(freshDatabase());
        $before = $lena->send('GET', '/session')->body;
        same(null, $before['user']);
        $after = $lena->signUp('Lena');
        same([201, 'Lena', 1], [$after->status, $after->body['user']['name'], $lena->newIds]);
        same(false, $before['csrf'] === $after->body['csrf'], 'same token');
        same(['id', 'name', 'email'], array_keys($after->body['user']), 'what the browser gets');

        same(null, $lena->send('DELETE', '/session')->body['user']);
        same([2, false], [$lena->newIds, isset($lena->session['user_id'])]);
        $again = $lena->send('POST', '/session', ['email' => 'lena.test@example.com', 'password' => 'correct horse']);
        same([200, 3], [$again->status, $lena->newIds]);
    },

    'wrong input gets the right status' => function (): void {
        $db = freshDatabase();
        $lena = new Browser($db);
        $lena->signUp('Lena');
        $text = $lena->send('POST', '/bookings', ['desk_id' => '1; DROP TABLE users', 'day' => TOMORROW, 'start_hour' => 9]);
        same([422, 'invalid'], code($text));
        same(['desk_id', 'end_hour'], array_keys($text->body['error']['fields']));
        same([415, 'not_json'], code($lena->send('POST', '/bookings')));
        same([404, 'not_found'], code($lena->send('GET', '/nothing')));
        same([404, 'not_found'], code($lena->send('GET', '/spaces/no-such-place/plan', query: ['day' => TODAY])));
        same([422, 'invalid'], code($lena->send('GET', '/spaces/paper-boat/plan', query: ['day' => ['x']])));
        $wrongMethod = $lena->send('PUT', '/bookings');
        same([405, 'wrong_method'], code($wrongMethod));
        same('GET, POST', $wrongMethod->headers['Allow']);
    },
];
