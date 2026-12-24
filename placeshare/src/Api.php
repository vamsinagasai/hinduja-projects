<?php

declare(strict_types=1);

namespace PlaceShare;

use DateTimeImmutable;
use PDO;

/** Turns a request into a response. It touches no globals, so tests can call it directly. */
final class Api
{
    private const ROUTES = [
        '~^/session$~' => ['GET' => 'showSession', 'POST' => 'signIn', 'DELETE' => 'signOut'],
        '~^/users$~' => ['POST' => 'signUp'],
        '~^/spaces$~' => ['GET' => 'listSpaces'],
        '~^/spaces/([a-z-]+)/plan$~' => ['GET' => 'showPlan'],
        '~^/bookings$~' => ['GET' => 'listBookings', 'POST' => 'book'],
        '~^/bookings/(\d{1,15})$~' => ['DELETE' => 'cancel'],
    ];

    private readonly Accounts $accounts;
    private readonly Bookings $bookings;
    private readonly Spaces $spaces;

    public function __construct(PDO $db, private readonly Session $session, private readonly DateTimeImmutable $now)
    {
        $this->accounts = new Accounts($db, $now);
        $this->bookings = new Bookings($db, $now);
        $this->spaces = new Spaces($db);
    }

    public function handle(Request $request): Response
    {
        try {
            [$action, $argument] = $this->route($request);
            if ($request->method !== 'GET' && !hash_equals($this->session->csrfToken(), $request->csrfToken)) {
                throw new ApiError(403, 'csrf', 'This page is out of date. Reload it and try again.');
            }
            return $this->$action($request, $argument);
        } catch (ApiError $error) {
            return Response::error($error);
        }
    }

    /** @return array{string, string} the method to call and the value from the path */
    private function route(Request $request): array
    {
        foreach (self::ROUTES as $pattern => $actions) {
            if (!preg_match($pattern, $request->path, $match)) {
                continue;
            }
            $action = $actions[$request->method] ?? throw new ApiError(
                405,
                'wrong_method',
                'This address does not support that.',
                headers: ['Allow' => implode(', ', array_keys($actions))],
            );
            return [$action, $match[1] ?? ''];
        }
        throw ApiError::notFound();
    }

    private function showSession(): Response
    {
        return $this->sessionResponse(200, $this->currentUser());
    }

    private function signUp(Request $request): Response
    {
        $input = $request->json(['name' => 'string', 'email' => 'string', 'password' => 'string']);
        $user = $this->accounts->signUp($input['name'], $input['email'], $input['password']);
        $this->session->signIn($user['id']);
        return $this->sessionResponse(201, $user);
    }

    private function signIn(Request $request): Response
    {
        $input = $request->json(['email' => 'string', 'password' => 'string']);
        $user = $this->accounts->signIn($input['email'], $input['password'], $request->ip);
        $this->session->signIn($user['id']);
        return $this->sessionResponse(200, $user);
    }

    private function signOut(): Response
    {
        $this->session->signOut();
        return $this->sessionResponse(200, null);
    }

    private function listSpaces(): Response
    {
        return new Response(200, ['days' => Bookings::openDays($this->now), 'spaces' => $this->spaces->all()]);
    }

    private function showPlan(Request $request, string $slug): Response
    {
        $day = $request->query['day'] ?? null;
        if (!in_array($day, Bookings::openDays($this->now), true)) {
            throw ApiError::invalid('Pick one of the days on the page.', ['day' => 'Pick another day.']);
        }
        return new Response(200, [
            'first_hour' => Bookings::firstHour($this->now, $day),
            'held' => $this->spaces->heldHours($slug, $day, $this->session->userId()),
        ]);
    }

    private function listBookings(): Response
    {
        return new Response(200, $this->bookings->listFor($this->requireUser()['id']));
    }

    private function book(Request $request): Response
    {
        $user = $this->requireUser();
        $input = $request->json(['desk_id' => 'integer', 'day' => 'string', 'start_hour' => 'integer', 'end_hour' => 'integer']);
        $booking = $this->bookings->book($user['id'], $input['desk_id'], $input['day'], $input['start_hour'], $input['end_hour']);
        return new Response(201, ['booking' => $booking]);
    }

    private function cancel(Request $request, string $id): Response
    {
        return new Response(200, ['booking' => $this->bookings->cancel($this->requireUser()['id'], (int) $id)]);
    }

    private function currentUser(): ?array
    {
        $id = $this->session->userId();
        return $id === null ? null : $this->accounts->find($id);
    }

    private function requireUser(): array
    {
        return $this->currentUser() ?? throw new ApiError(401, 'sign_in_first', 'Sign in to do this.');
    }

    private function sessionResponse(int $status, ?array $user): Response
    {
        return new Response($status, ['user' => $user, 'csrf' => $this->session->csrfToken()]);
    }
}
