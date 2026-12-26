# Data

Where every number ultimately comes from, what is covered, and what is
genuinely missing.

---

## Sources

| source | what it provides | notes |
|---|---|---|
| **ESPN** | results, fixtures, standings, knockout brackets, shootout scores, `winner` flags | ingested daily; the primary source |
| **football-data.co.uk** | historical results and prices | verify the price fields used in each study |
| **FBref** | schedules, historical match tables | **403 from datacentre IPs** — see below |
| **OpenFootball** | historical results | available in full warehouse rebuilds |

### Calendar coverage and freshness

The Explorer builder requests three calendar years per competition, checks
the competition slug and rejects responses at its 1,000-event limit. A short
response can still be incomplete. The season model reads a separate FBref
schedule. On 25 December 2026 its refresh stopped at the first HTTP 403,
leaving six retained schedules last verified on 11 August.

The saved season file had 1,007 Big Five fixtures. Explorer listed 1,008
remaining fixtures in those editions. The Forecast Lab matcher found 126
different dates among the 1,007 matches it could pair. The missing fixture
was Paris Saint-Germain against Stade Rennais on 6 March 2027 in Explorer.
Schedule dates can move again. The Lab reconciles matched fixtures for
display without changing stored probabilities or the original schedule file.

## The warehouse

SQLite, at `backend/data/warehouse.sqlite`, **gitignored**. The forecast pipeline needs the database. Saved public artifacts can be read independently.

Two invariants worth knowing if you read the schema:

- **`matches` is results-only.** It has held zero null-score rows for the life
  of the project, and every consumer — Elo, Dixon-Coles, the feature builder,
  the integrity checker — reads a row there as a fact about something that
  happened. Drawn-but-unplayed fixtures live in `scheduled_matches`.
- **Team identity is global; club names are competition-scoped.** ESPN's MLS
  scoreboard calls Inter Miami "Inter", which once put 28 matches on
  Internazionale's record from 2020 to 2023 — and *both* clubs were rated on
  it. This class of bug is why identity resolution is competition-aware.

### Integrity is checked, not assumed

`validate_warehouse_integrity` runs 9 checks and exits non-zero. Run it after
any ingest change. Two representative failures it exists to catch:

- **Duplicate fixtures.** Terse club names from one source scored below the
  fuzzy-match threshold against another source's spelling, creating a second
  team row, so the same match was inserted twice. Dortmund once "won" a
  Bundesliga title because a 7-0 was counted twice.
- **A source serving another competition's matches.** On 2026-08-13
  football-data answered a Premier League request with **National League**
  fixtures and a La Liga request with the **Portuguese Primeira Liga**. Every
  row-level check passed — 22 well-formed matches between real clubs with real
  scores — and two steps later the Premier League had 44 entrants and silently
  left the site. Files are now refused if their clubs are strangers to the
  competition they claim to be, *before* any name is resolved.

**Data-integrity work outscores modelling work here.** The 2026-08-10 repair
moved Dixon-Coles .0030 closer to the market on 2.5× the sample with no
modelling change at all.

---

## Coverage

**As of 25 December 2026**, the season file includes five projected tables
(eng.1, esp.1, ger.1, ita.1, fra.1) and completed MLS regular-season standings.
The scheduled Matchday publisher covers those five European leagues.
Historical market comparisons use fixtures with the relevant price data.

**Knockout competitions:** fourteen — UEFA Champions League, Europa League,
Conference League, Nations League; FIFA World Cup and Club World Cup; the
Euros; Copa América, Libertadores and Sudamericana; AFCON; AFC Asian Cup; Gold
Cup; CONCACAF Champions Cup.

**Season Explorer** includes 441 editions in 17 leagues, eight club cups
and nine international competitions, with 85,040 results and 3,740 future
fixtures. Of these, 3,543 have an Explorer forecast. Women's competitions
are included here. Domestic knockout cups are absent. Some historical
editions are partial. MLS 2024 has only three results in this archive.

MLS 2027 contains 210 Sprint fixtures. A separate 2027–28 key is missing.
Explorer ratings also use club names across competitions. Men's Liverpool
appears with two provider IDs (364 and 5492), so name-only history can mix
distinct clubs. These limitations matter for both forecasts and backtests.

## What is genuinely missing

The following limitations were recorded in earlier data reviews.

- **Referees outside England.** football-data publishes the column for England
  only, and ESPN carries officials only from 2022-23, so Spain, Germany, Italy
  and France sit at 0.8–1.8% coverage. Referee features are untestable there.
- **Historic kickoff times.** Missing clocks cannot establish a pre-event pick.
- **Weather** covers 66.6% of Wave A.
- **Injuries and lineups as a signal.** `player_form` and `match_events` were
  empty for the life of the project. Lineups now exist (759,920 rows over
  18,939 matches) and were measured: ratings-only .59471 versus ratings+lineups
  .59377, **delta −.00095, 95% CI [−.00219, +.00029] — no measurable effect.**
- **Result verification.** A score alone cannot establish regulation-time
  eligibility. See [the ledger rules](published-track-record.md).

A constant feature is not free: a zero-variance audit found 9 of 81 served
features constant, six of them because nothing fed them. They were removed
rather than left in place looking like signal.

## See also

- [Models](models.md) — what is fitted on this
- [Commands](../reference/cli.md) — how to rebuild any of it
