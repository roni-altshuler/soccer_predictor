# Reference — HTTP API

Selected Next.js handlers under `src/app/api/` serve the frontend.
Check HTTP status and payload. A missing artifact can return
`available: false` with HTTP 200. A failed read can return HTTP 503.
Examples illustrate field shapes. Inspect the dated source for current data.

## Forecasts

### `GET /api/v1/season/projections`

The full season projection artifact.

```jsonc
{
  "available": true,
  "generated_at": "2026-08-13T07:27:43Z",
  "method": { "model_version": "2026.08.1+27734fb2", "sims": 20000, "trained_through": "..." },
  "leagues": [
    {
      "competition_id": "eng.1",
      "name": "Premier League",
      "country": "England",
      "season": 2026,
      "fixtures_remaining": 380,
      "teams": 20,
      "relegation_places": 3,
      "top_cut": 4,
      "top_cut_label": "Champions League",
      "schedule_completeness": 1.0,
      "groups": null,                       // conferences, for grouped leagues
      "qualify_label": null,
      "measured": {                          // this league's own walk-forward
        "n_scored": 8373, "brier": 0.58266, "log_loss": 0.97986,
        "accuracy": 0.53505,
        "uniform": 0.66667, "base_rate": 0.64322, "always_home": 1.08758
      },
      "table": [ /* one row per club, with p_title, p_top_cut, p_relegation, points */ ]
    }
  ]
}
```

`measured` is the block `/evaluation` reads per league. A league with no
measured block renders without a number rather than with a zero.

### `GET /api/v1/season/refresh-status`

Check `state`, `attempted_at` and the per-league `last_verified_at`.
Retained schedules can be older than the forecast build.

### `GET /api/v1/season/fixtures`

Dates come from the saved season file. The Lab can display reconciled
Explorer dates for uniquely matched fixtures.

| param | type | default | meaning |
|---|---|---|---|
| `competition` | string | all | competition id, e.g. `esp.1` |
| `limit` | int | 0 (all) | cap on returned fixtures |

### `GET /api/v1/season/fixture/[uid]`

One fixture: 1X2, expected goals, the scoreline distribution, both Elo ratings.

### `GET /api/v1/tournaments/predictions`

Returns the bracket archive. Read `generated_at`, `method.sims` and
`tournaments[]`. Each edition has a competition ID, season and status.
The `is_current` flag refers to the file's snapshot. Completed odds are
retrospective simulations and may use later inputs. A round date cannot
verify publication time. See [the seven states](../tutorials/read-a-bracket.md#2-the-seven-states).

**Invariants** (enforced by `src/__tests__/lib/tournamentsArtifact.test.ts`
against the artifact on disk, not a fixture):

- exactly one `is_current` edition per competition, and no repeated season
- a tie is priced (`p_team_a`) **or** settled (`score`, `winner_id`), never both
- an edition ahead of the current one is an empty `awaiting_fixtures`
  placeholder backed by a real published fixture list
- slots form a power-of-two ladder down to 1; the tie at slot `s` is fed by
  `2s` and `2s+1`

### `GET /api/v1/tournaments/knockout`

The measured record for the knockout layer: `{ available, ties, brackets }`.
Either half may be `null` — the tie model and the bracket simulation are
separate claims and neither needs the other to be readable.

---

## Evidence

### `GET /api/v1/tracking/record`

This is the source for `/accuracy`. A successful read returns
`{ available: true, record, readAt }`. Inspect the schema 2 record's
`generatedAt`, `historyThrough`, `resultThrough` and `rows`.
`readAt` is request time. A valid record can contain no eligible games.
A missing record or unsupported women's ledger returns `available: false`.
An unreadable or invalid record returns 503. See [eligibility](../concepts/published-track-record.md).

### `GET /api/v1/evaluation`

Returns `live.json`. The `historical` block covers retrospective tests and
`live` is the legacy aggregate. `join` describes matching and
`snapshot_store` counts saved versions. Never pool those samples or
substitute either for the [verified record](../concepts/evaluation.md).

### `GET /api/v1/tracking/accuracy`

| param | type | default |
|---|---|---|
| `gender` | `M` or `F` | no gender filter |

The monthly Matchday archive uses a different scope from the strict ledger. Fields include `winner_accuracy`, `brier_score`,
`expected_calibration_error`, `calibration_bins`, `recent_accuracy`,
`recent_form`, `total_predictions`, `completed_predictions`,
`pending_predictions`, `scope`.

### `GET /api/v1/tracking/accuracy/summary`

Summarises the scoped monthly archive with a `by_league` rollup keyed by league name. This route does not apply the filters above.

### `GET /api/v1/tracking/recent`

| param | type | default |
|---|---|---|
| `gender` | `M` or `F` | no gender filter |
| `limit` | int | 50 (maximum 200) |
| `completed_only` | bool | `false` |

### `GET /api/v1/accuracy/market` · `/baselines` · `/track-record` · `/projection-calibration`

The committed benchmark artifacts: market price benchmarks, the baseline
ladder, per-league records (`?league=<id>` filters), and the season-projection
calibration record.

---

## Football data

### `GET /api/v1/standings`

| param | type | default |
|---|---|---|
| `competition` | string | `eng.1` |
| `season` | int | current |

```jsonc
{ "available": true, "competition": "eng.1", "name": "Premier League",
  "season": 2026, "seasonLabel": "2026-27",
  "seasons": [ { "year": 2026, "label": "2026-27" } ],
  "groups": [ { "name": "Premier League", "teams": [ /* rank, club, played, points, ... */ ] } ] }
```

Groups are preserved rather than flattened, which is what makes one route serve
both a league table and a Champions League league phase. **A season is offered
only once it has started** — ESPN lists a season the moment it is created, so
listing all of them offered a table of twenty zeroes.

### `GET /api/top-scorers/[league]`

| param | type | default |
|---|---|---|
| `season` | int | the season being played |

### `GET /api/todays_matches` · `/api/live_scores` · `/api/match/[id]`

Live football from ESPN. `/api/match/[id]` carries the full detail payload used
by the match page.

### On-demand predictions

The POST routes `/api/predict/any-teams`, `/api/predict/head-to-head` and
`/api/predict/cross-league` are separate from the saved archive. A response
generated at request time is ineligible as proof of a past prediction.

## Rate limits and caching

Cache behavior and upstream availability vary by route. For an audit use
the [committed artifacts](artifacts.md) from a specific revision.

## See also

- [Artifacts](artifacts.md) — the files these routes serve
- [Commands](cli.md) — how those files are produced
