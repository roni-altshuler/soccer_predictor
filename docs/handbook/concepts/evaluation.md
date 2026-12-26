# Evaluation

Start with the question you want to answer. Historical tests, the legacy
aggregate, the verified record and monthly picks are **never added together**.

## Which record am I reading?

| Source | What it can establish | 25 December 2026 export |
|---|---|---|
| `/accuracy` · `track_record.json` | Correct outcomes among eligible saved season forecasts | **0 eligible settled games**. No hit rate. |
| `/evaluation` · `live.json → historical` | Retrospective Big Five walk-forward test, 2000–2025 | 43,433 matches, Brier .59303, accuracy 51.788%, ECE .00987 |
| `/evaluation` · `live.json → live` | Legacy season snapshot and result matching, with weaker timing checks | 1,380 results, Brier .60714, accuracy 49.493% |
| Matchday · `predictions_YYYY-MM.json` | Individual match picks and any recorded outcomes | Separate archive, outside the strict ledger |

The historical test uses day-grouped features and refits on earlier seasons.
Its predictions were produced retrospectively. The older aggregate includes
multiple model versions and scopes. The field name `live_published` does not
prove when each match started, which result period was used, or what a
reader saw. Neither percentage is a substitute for an empty Accuracy sample.

## What counts on Accuracy?

The [verification rules](published-track-record.md) require a unique event,
a valid model and probability triple, evidence of an earlier training cutoff,
and the last saved forecast strictly **before kickoff** across versions.
The verified result must cover 90 minutes plus stoppage time. Extra time and
shootouts answer a different question. Exact scorelines have a separate
denominator and require an original score prediction for the same period.

The December export covers 261,168 snapshot rows for 5,041 fixture IDs.
It reports 5,041 unverified saved records and 93 known games with no matching
forecast. These count different things. None of the unverified records
establishes a verified win or loss. A recent export timestamp establishes
when the file was built, even when `resultThrough` is null.

## How a saved pick differs from a snapshot

The season pipeline stores snapshots under
`(fixture_uid, generated_at, model_version)`. The writer uses
`INSERT OR IGNORE` so a later run can add another snapshot. This protects
an existing key in that writer. It cannot prove publication, actual kickoff,
or uninterrupted history across imports and exports. The older
`final_before_kickoff` lookup alone cannot verify eligibility.

The scheduled Matchday publisher keeps the first eligible pick per ESPN
event across monthly files. A later result can settle that pick. The new
write guard leaves gaps and earlier timestamps intact. Do not reconstruct
missing picks from today's model. Season Explorer also has its own rolling
forecast file and historical tests.

## What about knockout competitions?

The tie benchmark splits on season numbers, which overlap across calendars.
The trophy simulation reconstructs actual brackets and uses later round dates
for features such as ratings and recent form. These inputs can include results
unknown at the opening round. Read the 85-tournament backtest and finished
editions as [retrospective reconstructions](models.md#4-trophy--bracket-simulation).
A round date cannot establish when a probability was saved.

## See also

- [Scoring](scoring.md) — what Brier, log loss and ECE reward
- [Judge the model](../tutorials/judge-the-model.md) — how to check these claims
  yourself
- [Artifacts](../reference/artifacts.md) — the files behind both pages
