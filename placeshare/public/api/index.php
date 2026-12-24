<?php

declare(strict_types=1);

// Every /api/... address ends up here. This is the only PHP file in the web root.

use PlaceShare\Api;
use PlaceShare\Database;
use PlaceShare\Request;
use PlaceShare\Response;
use PlaceShare\Session;

require dirname(__DIR__, 2) . '/src/bootstrap.php';

ini_set('display_errors', '0');
ini_set('log_errors', '1');

try {
    $var = dirname(__DIR__, 2) . '/var';
    $now = new DateTimeImmutable();
    $https = ($_SERVER['HTTPS'] ?? 'off') !== 'off';
    $db = Database::open("$var/placeshare.sqlite", $now);
    $session = Session::start("$var/sessions", $https);
    $response = (new Api($db, $session, $now))->handle(Request::fromGlobals());
} catch (Throwable $error) {
    error_log((string) $error);
    $response = new Response(500, ['error' => ['code' => 'broken', 'message' => 'Something broke on our side. Please try again.']]);
}
$response->send();
