# Seva Desk

A web app for running college volunteer drives: people join shifts, coordinators check them in, and everyone gets their hours.

![The list of drives, with a drawing for each kind](../docs/images/seva-desk-home.png)

The idea comes from Hinduja's three years as a volunteer and technical lead with the National Service Scheme (June 2022 to May 2025). This is a new project. It is not affiliated with NSS, and NSS has not used it.

## What you can do with it

**As a volunteer:** browse drives, join a shift, or get in line when it is full. When someone leaves, the next person moves up on their own. You see your shifts, your check-in code and your hours, and you can print a certificate that anyone can check on a public page.

**As a coordinator:** create and edit a drive with its shifts, watch attendance live, check people in by code, close the drive to credit hours, and download the list as CSV.

![Checking in a volunteer by code](../docs/images/seva-desk-check-in.png)

## Run it

You need Java 21. The Maven wrapper downloads Maven the first time.

```sh
cd seva-desk
./mvnw spring-boot:run
```

Open http://127.0.0.1:8805 and choose Sign in. The page has one button for a sample volunteer (Asha) and one for a sample coordinator (Leela). To see both sides, use a private window for the second one.

A good first tour: copy Asha's code from My shifts, then check her in as Leela under Blood donation camp. After that, close Lakeside clean-up and look at Asha's hours again.

Data is kept in `seva-desk/data`. The sample drives are dated around the day of the first run, so stop the app and delete that folder when you want fresh ones.

## How it works

Spring Boot 3.5, Spring Security, Spring Data JPA, Flyway and an H2 file database. Pages are rendered on the server with Thymeleaf. JavaScript is used in two places only: the live attendance page and the shift rows in the drive form.

```mermaid
flowchart LR
  P[Pages: Thymeleaf] --> C[Controllers]
  J[attendance.js] -->|JSON| A[AttendanceApi]
  C --> S[Services: all the rules]
  A --> S
  S --> R[Repositories] --> D[(H2)]
```

## Two decisions worth reading

**A shift can never be overfilled.** Counting the people and then adding one is not safe when fifty people press Join together. So every change to a shift's places first locks that shift's row (`ShiftRepository.lock`), and the others wait their turn. Joining also locks the person's row, because two overlapping shifts are two different rows and one person could otherwise get into both. Locks are always taken in the same order, which avoids deadlocks. The cost is that people joining the same shift go one at a time. For a college drive that is fine, and it is much easier to reason about than retrying failed updates.

**A place in the waiting list counts as a commitment.** You cannot wait for one shift and join another at the same time of day. It is a little strict, but it means moving up is always possible and never creates a clash. For the same reason a shift's time is fixed once someone has joined it.

Smaller ones: security refuses any address that is not listed, certificates keep their own copy of the totals so a printed one never changes, and CSV cells that look like formulas are turned into plain text.

## Tests

```sh
cd seva-desk
./mvnw test
```

75 tests, on an in-memory database:

- `ConcurrencyTest`: 50 threads for 5 places, 5 people leaving at once, and one person racing into two overlapping shifts. Each runs five times. With either lock taken out, they fail.
- `SignupRulesTest`, `DriveRulesTest`, `AttendanceTest`: the rules, with a clock the tests can move.
- `SecurityTest`: every private address with the right role, the wrong role and nobody signed in, plus CSRF, escaping and error formats.
- `CsvTest`: formula injection and quoting.

## Limits

- There is no page to create an account. The sample people are the only ones, and `seva.demo-data=false` starts with none.
- Nobody is emailed when they move up. They see it on My shifts.
- Every coordinator can manage every drive.
- Sign-in attempts are not rate limited. Add that, and HTTPS, before putting it on the internet.
- A shift starts and ends on the same day.
- The live list asks the server every four seconds. It does not use a push connection.
- H2 suits one running copy of the app. For more, move to a server database and run the concurrency tests against it.

## Where things are

```
src/main/java/sevadesk/
  account/      people, roles, security rules
  drive/        drives and shifts: read (DriveCatalog) and change (DriveService)
  signup/       joining, leaving, waiting list
  attendance/   check-in, live list, CSV
  certificate/  certificates and the public check
  common/       Indian time, codes, errors
src/main/resources/
  db/migration/ the tables
  templates/    pages
  static/       styles, scripts and drawings (brand/ is copied from ../brand)
```
