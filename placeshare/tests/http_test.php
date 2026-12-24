<?php

declare(strict_types=1);

// Checks the parts that only exist over HTTP: cookies, headers and what the web
// server gives away. It needs a running server, so it is opt-in:
//   PLACESHARE_URL=http://127.0.0.1:8000 php placeshare/tests/run.php
// It adds two test accounts and one booking (cancelled again) to that server's database.

$base = getenv('PLACESHARE_URL');
if (!$base) {
    echo "  skipped, set PLACESHARE_URL to run these\n";
    return [];
}

/** @return array{status: int, headers: string, body: string, json: ?array, cookie: ?string} */
function http(string $method, string $path, ?array $json = null, string $cookie = '', string $csrf = ''): array
{
    $headers = ["Cookie: placeshare=$cookie", "X-CSRF-Token: $csrf"];
    if ($json !== null) {
        $headers[] = 'Content-Type: application/json';
    }
    $context = stream_context_create(['http' => [
        'method' => $method,
        'header' => $headers,
        'content' => $json === null ? '' : json_encode($json),
        'ignore_errors' => true,
        'timeout' => 20,
    ]]);
    $stream = fopen(getenv('PLACESHARE_URL') . $path, 'r', false, $context);
    $lines = stream_get_meta_data($stream)['wrapper_data'];
    $body = stream_get_contents($stream);
    $head = implode("\n", $lines);
    return [
        'status' => (int) explode(' ', $lines[0])[1],
        'headers' => $head,
        'body' => $body,
        'json' => json_decode($body, true),
        'cookie' => preg_match('/^set-cookie: placeshare=([^;]+)/mi', $head, $match) ? $match[1] : null,
    ];
}

/** Signs up a new person and returns [cookie, csrf]. */
function httpSignUp(): array
{
    $visit = http('GET', '/api/session');
    $new = http('POST', '/api/users', [
        'name' => 'Http Test',
        'email' => bin2hex(random_bytes(6)) . '.test@example.com',
        'password' => 'correct horse',
    ], $visit['cookie'], $visit['json']['csrf']);
    same(201, $new['status'], 'sign-up');
    return [$new['cookie'], $new['json']['csrf'], $visit['cookie']];
}

return [
    'the session cookie is HttpOnly and SameSite' => function (): void {
        $visit = http('GET', '/api/session');
        same(200, $visit['status']);
        same(1, preg_match('/^set-cookie: placeshare=.*httponly.*samesite=lax/mi', $visit['headers']), 'cookie flags');
        same(1, preg_match('~^content-type: application/json~mi', $visit['headers']), 'json');
    },

    'signing up replaces the session id and the old one is worthless' => function (): void {
        [$cookie, , $oldCookie] = httpSignUp();
        same(false, $cookie === $oldCookie, 'same id');
        same('Http Test', http('GET', '/api/session', cookie: $cookie)['json']['user']['name']);
        same(null, http('GET', '/api/session', cookie: $oldCookie)['json']['user']);
        same(null, http('GET', '/api/session', cookie: 'an-id-i-made-up')['json']['user']);
    },

    'book, see and cancel through the real address' => function (): void {
        [$cookie, $csrf] = httpSignUp();
        $spaces = http('GET', '/api/spaces')['json'];
        $day = $spaces['days'][13];
        $desk = $spaces['spaces'][0]['desks'][0]['id'];
        // 8 to 9 in the morning is before any sample booking.
        $input = ['desk_id' => $desk, 'day' => $day, 'start_hour' => 8, 'end_hour' => 9];
        same(403, http('POST', '/api/bookings', $input, $cookie)['status'], 'without the token');
        $booked = http('POST', '/api/bookings', $input, $cookie, $csrf);
        same(201, $booked['status'], 'booking');
        same(409, http('POST', '/api/bookings', $input, $cookie, $csrf)['status'], 'the same again');
        $id = $booked['json']['booking']['id'];
        same([$id], array_column(http('GET', '/api/bookings', cookie: $cookie)['json']['upcoming'], 'id'));
        same(200, http('DELETE', "/api/bookings/$id", null, $cookie, $csrf)['status'], 'cancel');
    },

    'the code and the database cannot be downloaded' => function (): void {
        same(200, http('GET', '/')['status'], 'the page');
        foreach (['/var/placeshare.sqlite', '/../var/placeshare.sqlite', '/%2e%2e/var/placeshare.sqlite', '/src/Api.php', '/../src/Api.php', '/database/schema.sql'] as $path) {
            $body = http('GET', $path)['body'];
            foreach (['SQLite format', '<?php', 'CREATE TABLE'] as $secret) {
                same(false, str_contains($body, $secret), "$path leaks $secret");
            }
        }
    },
];
