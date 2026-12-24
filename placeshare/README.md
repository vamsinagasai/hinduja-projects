# PlaceShare

A small web app for booking a desk in a shared space, by the hour, from a drawn floor plan.

**[Open PlaceShare in your browser](https://hinduja-kanakala.netlify.app/placeshare/)**, nothing to install. [How that works](../browser).

![The floor plan of Banyan House with free desks, taken desks and one desk that is yours](../docs/images/placeshare-plan.png)

## What you can do

- Look at three made-up spaces and see which desks are free, taken or yours for a day and time.
- Click a desk to see its whole day, then book it. No account is needed until that moment, and after signing up the booking you picked goes through.
- Get a ticket with a code, see all your bookings and cancel the ones that have not started.
- Do all of it with a keyboard, or on a phone.

![The ticket after booking](../docs/images/placeshare-ticket.png)

## Run it

You need PHP 8.2 or newer with the `pdo_sqlite` extension. There is nothing to install. From the repo root:

```sh
php -S 127.0.0.1:8000 -t placeshare/public
```

Open http://127.0.0.1:8000. The first request creates `placeshare/var/placeshare.sqlite` and fills it with the spaces and some sample bookings. Delete the `var` folder to start again.

## How it works

The browser runs plain JavaScript modules. PHP answers with JSON and never builds HTML. SQLite holds the data.

```mermaid
sequenceDiagram
  participant A as Asha
  participant S as PHP
  participant D as SQLite
  participant R as Ravi
  A->>S: book desk A1, 10 to 12
  R->>S: book desk A1, 11 to 13
  S->>D: transaction: booking + rows for 10, 11
  D-->>S: saved
  S-->>A: 201, ticket
  S->>D: transaction: booking + rows for 11, 12
  D-->>S: primary key (A1, day, 11) already exists
  S-->>R: 409, "somebody just booked this desk"
```

## Decisions worth a look

**The database prevents double booking, not the code.** Checking "is it free?" and then inserting leaves a gap where somebody else can book. So a booking also writes one row per hour into `booking_hours`, in the same transaction:

```sql
PRIMARY KEY (desk_id, day, hour),  -- one holder per desk and hour
UNIQUE (user_id, day, hour)        -- one desk per person and hour
```

If any hour is taken, the whole transaction is rolled back and the visitor gets a 409. The page then loads the plan again, so the desk they lost shows as taken. The price is that bookings are whole hours, and a 9 hour booking is 9 rows. For desks that is a fair trade. For minutes I would use PostgreSQL and an exclusion constraint on a time range.

**The plan sends held hours, not a yes or no per desk.** One response covers a space for a whole day. Changing the time repaints the desks without asking the server again, and the same data draws the day strip of a desk. The response says which hours are yours and never who has the others.

**Sign-in.** Passwords are hashed with bcrypt. The session cookie is HttpOnly and SameSite=Lax, and the session id changes on sign-in and sign-out. Every write needs a CSRF token in a header. After 5 wrong passwords for one email from one address, sign-in stops for 15 minutes. Each try is counted before the password is checked, so sending many at once does not help.

**Only `public/` is served.** The code, the schema and the database sit next to it, not inside it.

## Tests

```sh
php placeshare/tests/run.php
```

Plain PHP, no test library. They cover overlapping ranges, time limits, cancelling, sign-in limits, CSRF and status codes. In the race test, six separate PHP processes try to book the same desk at the same moment, and exactly one may succeed.

Cookies and file access only exist over HTTP. To test those too, start the server and run:

```sh
PLACESHARE_URL=http://127.0.0.1:8000 php placeshare/tests/run.php
```

This adds two test accounts to that server's database.

## Limits

- Email addresses are not checked, there is no password reset, and sign-up has no rate limit.
- All spaces share one time zone, Asia/Kolkata.
- The plan updates when you change something or come back to the tab, not live.
- Sample bookings cover the 14 days after the first run. Later days start empty.
- PHP's built-in server is for development. Behind a real web server, point the web root at `public/`, send unknown `/api/...` addresses to `public/api/index.php`, and use HTTPS.

## Folders

```
public/     web root: the page, the drawings and api/index.php
src/        PHP classes: routing, bookings, accounts, session, database
database/   schema.sql and the sample data
tests/      the tests and the runner
```
