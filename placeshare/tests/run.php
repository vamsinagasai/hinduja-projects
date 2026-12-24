<?php

declare(strict_types=1);

// Runs every tests/*_test.php file: php placeshare/tests/run.php

require dirname(__DIR__) . '/src/bootstrap.php';
require __DIR__ . '/helpers.php';

// A warning or a deprecation is a failure too.
set_error_handler(static function (int $level, string $message, string $file, int $line): bool {
    return (error_reporting() & $level) ? throw new ErrorException($message, 0, $level, $file, $line) : false;
});

$failures = 0;
$passed = 0;
$run = static function (string $name, Closure $body) use (&$failures, &$passed): void {
    try {
        $body();
        $passed++;
        echo "  ok    $name\n";
    } catch (Throwable $error) {
        $failures++;
        echo "  FAIL  $name\n        " . get_class($error) . ': ' . $error->getMessage()
            . "\n        " . basename($error->getFile()) . ':' . $error->getLine() . "\n";
    }
};

foreach (glob(__DIR__ . '/*_test.php') as $file) {
    echo basename($file, '.php') . "\n";
    foreach (require $file as $name => $body) {
        $run($name, $body);
    }
}

echo "\n$passed passed, $failures failed\n";
exit($failures ? 1 : 0);
