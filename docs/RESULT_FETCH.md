# Scheduled Matchday picks and results

## Before kickoff

`python -m backend.scripts.predict_upcoming` writes the monthly Matchday archive.
The scheduled pipeline settles known results first. It then considers only
explicitly scheduled games inside its UTC date window. ESPN must confirm the
clock (`timeValid` set to true). Event and competition IDs and kickoff instants
must agree. Each game requires distinct home and away identities.

A kickoff at or before the check is too late. The publisher checks again
before inference and when appending a new pick. It retains the provider event,
competition and side IDs, the scheduled `kickoff_at`, UTC `match_date` and
aware UTC `prediction_timestamp`. This is the local generation time. It cannot
prove when a deployment became visible or that the provider schedule held.

The first archived pick for an event is retained, including pending picks
made by earlier models. The publisher checks all months again before saving.
Duplicate observations must agree. A conflict or unreadable archive fails the
run. Unconfirmed times are logged and withheld. Each changed month is
replaced atomically. A multi-month run has no shared transaction or writer
lock. The workflow publishes only after a successful generation step.

A moved game can remain pending because settlement checks the original UTC
date. Do not create a second pick to repair it. No historical timestamp or
forecast is upgraded. This scheduled writer is separate from other tracker
clients and the [strict season snapshot ledger](handbook/concepts/published-track-record.md).
A monthly record alone cannot establish verified accuracy.

## After kickoff

`python -m backend.scripts.fetch_outcomes` requests only the distinct league/UTC
calendar dates with past-due pending predictions. Daily ESPN scoreboard queries
avoid the rejected date-range contract; ISO timestamps and offsets are normalized
to a UTC date. Future dates are skipped. Requests use an explicit event limit.

HTTP, transport, JSON, or schema failures make the CLI exit 1 and stop the
prediction workflow before generation, feedback, or artifact commits. Valid empty
scoreboards and unfinished matches succeed without settling anything. A finished
match requires an event ID, one home and away side, and explicit nonnegative
integer scores. Missing scores never become zero. Conflicting duplicate final
scores fail the batch.

Settlement requires the exact ESPN event ID within the requested competition and
date. Home-team substrings are not evidence of fixture identity and are no longer
used. Existing recorded outcomes are not rewritten. All requested dates and
prediction files must validate before publication. Modified files are staged and
atomically replaced; publication exceptions restore earlier replacements. Sudden
process termination across several file replacements is not a filesystem-wide
transaction. The workflow commits only after successful execution.

## Offline checks

```sh
python -m pytest backend/tests/test_upcoming_fetch.py backend/tests/test_fetch_outcomes_failures.py -q
```

These tests use isolated archives and mocked provider responses. They do
not verify current provider availability. Settlement changes the outcome
fields in monthly files. The separate warehouse refresh, model training
and season evaluation jobs have their own data and freshness checks.
