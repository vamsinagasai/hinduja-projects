<?php

declare(strict_types=1);

return [
    'the password is stored as a hash' => function (): void {
        $db = freshDatabase();
        accounts($db)->signUp('Lena', 'lena.test@example.com', 'correct horse');
        $hash = $db->query("SELECT password_hash FROM users WHERE name = 'Lena'")->fetchColumn();
        same(true, password_verify('correct horse', $hash), 'hash matches');
        same(false, str_contains($hash, 'correct'), 'plain text in the hash');
    },

    'an email can be used once, in any letter case' => function (): void {
        $db = freshDatabase();
        accounts($db)->signUp('Lena', 'lena.test@example.com', 'correct horse');
        $error = refused(409, 'email_taken', fn () => accounts($db)->signUp('Other', 'LENA.test@example.com', 'another one'));
        same(['email'], array_keys($error->fields));
        same('Lena', accounts($db)->signIn(' Lena.Test@example.com', 'correct horse', 'ip')['name']);
    },

    'a bad form names every wrong field' => function (): void {
        $error = refused(422, 'invalid', fn () => accounts(freshDatabase())->signUp('  ', 'not an email', 'short'));
        same(['name', 'email', 'password'], array_keys($error->fields));
        refused(422, 'invalid', fn () => accounts(freshDatabase())->signUp('Lena', 'l@example.com', str_repeat('x', 73)));
    },

    'a wrong password and an unknown email get the same answer' => function (): void {
        $db = freshDatabase();
        accounts($db)->signUp('Lena', 'lena.test@example.com', 'correct horse');
        $wrong = refused(401, 'wrong_sign_in', fn () => accounts($db)->signIn('lena.test@example.com', 'nope', 'ip'));
        $unknown = refused(401, 'wrong_sign_in', fn () => accounts($db)->signIn('nobody@example.com', 'nope', 'ip'));
        same($wrong->getMessage(), $unknown->getMessage());
    },

    'nobody can sign in as a sample neighbour' => function (): void {
        refused(401, 'wrong_sign_in', fn () => accounts(freshDatabase())->signIn('asha@example.com', '!', 'ip'));
    },

    'five wrong passwords lock that email for 15 minutes' => function (): void {
        $db = freshDatabase();
        accounts($db)->signUp('Lena', 'lena.test@example.com', 'correct horse');
        for ($i = 0; $i < 5; $i++) {
            refused(401, 'wrong_sign_in', fn () => accounts($db)->signIn('lena.test@example.com', 'nope', 'ip'));
        }
        $error = refused(429, 'too_many_tries', fn () => accounts($db)->signIn('LENA.test@example.com', 'correct horse', 'ip'));
        same('900', $error->headers['Retry-After']);
        // Somebody else at another address is not affected, and the lock ends.
        same('Lena', accounts($db)->signIn('lena.test@example.com', 'correct horse', 'other ip')['name']);
        same('Lena', accounts($db, '2030-01-07 10:35:00')->signIn('lena.test@example.com', 'correct horse', 'ip')['name']);
    },

    'one address cannot try many emails' => function (): void {
        $db = freshDatabase();
        $add = $db->prepare("INSERT INTO sign_in_attempts (email, ip, attempted_at) VALUES (?, 'ip', ?)");
        for ($i = 0; $i < 20; $i++) {
            $add->execute(["person$i@example.com", at()->getTimestamp()]);
        }
        refused(429, 'too_many_tries', fn () => accounts($db)->signIn('lena.test@example.com', 'nope', 'ip'));
    },
];
