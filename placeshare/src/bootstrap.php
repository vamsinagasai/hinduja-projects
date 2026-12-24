<?php

declare(strict_types=1);

date_default_timezone_set('Asia/Kolkata');

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'PlaceShare\\')) {
        require __DIR__ . '/' . substr($class, strlen('PlaceShare\\')) . '.php';
    }
});
