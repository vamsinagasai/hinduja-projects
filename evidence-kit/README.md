# Evidence Kit

Take a read-only snapshot of a computer you own, seal it, and read it as a clear web page.

![A snapshot report. A smiling folder sits next to the title, with the seal status and a short list of things worth a second look below it.](../docs/images/evidence-kit-report.png)

All pictures show made-up sample data.

## What you can do with it

- See what is on a computer: accounts, startup items, listening ports, running programs, apps, disks, network, USB devices and, if you name a folder, its newest files.
- Check later that nothing in the snapshot was edited, removed or added.
- Compare two snapshots and see what is new, gone and changed.
- Search, print or share the report. It is one HTML file that never goes online.

## Run it

You need Python 3.9 or newer and nothing else. The demo reads nothing from your computer.

```sh
cd evidence-kit
python3 -m evidence_kit demo --out demo-monday
python3 -m evidence_kit report demo-monday          # open demo-monday/report.html

python3 -m evidence_kit demo --later --out demo-thursday
python3 -m evidence_kit compare demo-monday demo-thursday --html demo-changes.html
```

For your own computer:

```sh
python3 -m evidence_kit collect --out case-1        # lists what it will read, then asks
python3 -m evidence_kit report case-1
python3 -m evidence_kit verify case-1 --seal "the value you wrote down"
```

`--folder` adds a list of recent files, `--skip` leaves sections out and `--yes` skips the question. `verify` exits with 0 when the case is untouched, 1 when it was changed and 2 when it cannot be read.

![The comparison page, with new, gone and changed rows marked by coloured labels.](../docs/images/evidence-kit-compare.png)

## What it never reads

File contents, passwords, browser history, keystrokes and command-line arguments, because arguments often hold secrets. Accounts are names only and USB serial numbers are left out. Nothing leaves the computer, and only your user can open the case folder on macOS and Linux.

A case still describes a real computer in detail. Treat it as private.

## How it works

```mermaid
flowchart LR
  A[Collectors] -->|side by side, with a time limit| B[JSON files]
  B --> C[Manifest with hash chain]
  C --> D[Seal value]
  B --> E[Report]
  B --> F[Comparison]
```

Each section is one function per operating system, and `sections.py` describes all of them once for the question, the comparison and the report. Each answer is saved as JSON with sorted keys, so the same data always gives the same bytes. The manifest lists every file with its SHA-256, and each entry also hashes the one before it. The last link is the seal.

## Decisions worth explaining

**A seal is only as good as the place you keep it.** Someone who can edit the case can also build a new, valid manifest. A test does exactly that, and plain `verify` accepts it. Only `verify --seal` with the value you noted somewhere else catches it, so the tool says this every time. A signature would be stronger, but then a private key needs a safe place too.

**A stuck collector cannot hold up the rest.** Python cannot stop a thread. Each collector therefore runs in a daemon thread that its pool worker waits for only until the limit. After that the worker moves on, the late answer is dropped and the section is recorded as timed out. Commands are killed at the same limit. The cost is one forgotten thread until the program ends.

On one Apple laptop, reading all sections except files took a median of 0.29 seconds with six workers and 0.62 seconds one by one (five runs each, after one warm-up run).

**No answer is not an empty answer.** If the second snapshot could not read the disks, the comparison says "not compared" instead of showing every disk as gone.

**Everything in a case is untrusted.** A file can be named like a script tag. All values are escaped in one place, and the page's security policy allows only the exact script and styles it was built with. Hidden characters that reverse text, a trick to make an `.exe` look like a `.pdf`, are spelled out.

## Tests

```sh
cd evidence-kit
python3 -m unittest discover -s tests
```

They cover edited, removed, added, renamed and re-sealed cases, damaged manifests, time limits, hostile text in the report, and the parsers for all three systems with made-up command output.

## Honest limits

- Only the macOS collectors have been run on a real computer. The Linux and Windows parsers are tested with made-up output.
- It runs with your rights, so other users' ports and programs may be missing or unnamed.
- A computer that is already taken over can lie to any tool that runs on it. This is for learning and for keeping an eye on your own machine, not for a court.
- The report file is not sealed, because it can be rebuilt from the case at any time.

## About this project

The idea comes from the topic of Hinduja's 2023 internship, endpoint forensics. This is a new and independent project. It contains no code, data or design from that employer and is not affiliated with it.
