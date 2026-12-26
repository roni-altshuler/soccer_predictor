# Tutorial — follow a season

**You will need:** `/leagues`, then any competition.

**By the end** you will be able to read a projected table, know what its
probabilities are a share *of*, and know which of them the project itself does
not fully trust.

---

## 1. The five tabs

Check the season label in **Leagues**. Overview, Standings, Top Scorers,
Fixtures and Simulator depend on the competition and available data. The
selector requests historical standings and scorers, but recent results and
upcoming games use a window around today. If the requested table fails to
load, the fallback can reflect the current season.

For historical fixtures, open **Season explorer** and select the competition
and edition directly. The 2027 MLS entry covers the Sprint fixtures. It
cannot identify the separate 2027–28 season.

## 2. Reading the projected table

The 25 December 2026 saved projections used 20,000 simulated seasons.
Each raw probability represents the share of simulations with that outcome.
The completed 2026 MLS record instead shows observed regular-season results.

- `p_title` — won the league. In MLS this is the Supporters' Shield, and a
  club's real season is `p_group_title` (won its conference) and `p_qualify`
  (reached the playoffs).
- `p_top_cut` — finished in the band that matters for that competition. The
  band is per league, because fourth is a Champions League place in a top flight
  and the Supporters' Shield is a single position in MLS. It is never hard-coded
  as "Top 4".
- `p_relegation` — finished in the drop zone, where the competition has one.

The projected points column is the **mean** across simulations, which is why it
carries decimals and why the ordering can differ from the title-probability
ordering. Those are two different questions.

## 3. It tightens as the season runs

A projection is not a preseason snapshot. The pipeline replays available
verified results, refits and re-simulates. Successful result refreshes determine
its cutoff; a new build does not imply results through yesterday. The schedule
notice separately reports a checked, degraded or unknown fixture refresh.
Retained schedules may have outdated kickoff times or postponements; even a
successful schedule check does not verify the latest results. Points already banked seed
the simulation and played fixtures leave the remaining set, so the same page in
March is a much narrower claim than in August.

If a league shows a mid-season table in what looks like preseason, check the
calendar rather than the code — Brazil runs a summer season and is often 215
matches in when Europe is at zero.

## 4. What not to over-read

The older league simulator recorded about 69.8% in a probability band
centred near 80%. That finding concerns the older backtest. A projection's
precision also depends on the schedule, participants and data available
at its cutoff. Check [Scoring](../concepts/scoring.md#calibration).

## 5. The Simulator tab

Treat interactive scenarios separately from saved forecasts. The simulator
can use current standings and a generated schedule even when a historical
edition is selected. It cannot establish a forecast made at an earlier date.
The completed 2026 MLS regular-season view omits the simulator.

## Compare two clubs

From a league page, open **Compare clubs · Season snapshot**. Both selectors
use the same competition and season in the committed `season_projections.json`
artifact. Selecting a club already on the other side swaps the pair.

**Recorded points / games played** describes the snapshot's results sample.
Points per game divides those two values, including any recorded deduction.
Different opponents, schedules and small samples limit this comparison. Zero
games gives an unavailable rate; missing fields stay unavailable, not zero.
The adjacent **projected final points** is the existing model's mean across
season simulations, explicitly a forecast. It is not a prediction of a match
between the selected clubs or evidence that one model is better.

The source link opens the exact existing serving artifact. Its build time is
shown separately from the latest result date, which this artifact does not
supply per league. A later build does not establish fresh results: the verified
European results in the October 7 audit still end September 20, 2026.
This view uses the published men's snapshot and withholds it for a women's
preference. It adds no ingestion, training or injury refresh.

Goals, shot-level xG, injuries and player values are absent here. **Shot-level
xG** estimates the chance an individual shot becomes a goal, using shot
characteristics; goals scored and a match forecast's expected-goal totals are
different measures. Missing shot data cannot be reconstructed from points.
The MIT-licensed [educational xG project](https://github.com/grandngom/xG-model-football)
illustrates logistic regression with distance/angle and contextual features on
only 50 matches (1,390 shots). It is a learning reference; none of its data,
assets or model is imported into Pitchverse.

## Explore match evidence

Open **Explore [club] match evidence** below a comparison card, or **Explore
match evidence** on the league page. Choose a club, a start date and **Archive
cutoff (UTC)**, then apply the dates. The view counts distinct matches and
results on file through the selected day. For a date-only fixture the stored
forecast must precede match day. For legacy timestamps without an offset,
the filter allows a 12-hour margin for uncertain ordering. Neither check
establishes when a pick or score was public. These archive checks are
separate from the [verified ledger](../concepts/published-track-record.md).

Each card shows three outcome probabilities and the model's goal expectation
beside the score on file. Goal expectations are estimates of match goals, not
shot-level xG or player skill. **Timing and model context** opens the record's
timestamps, identifier and Elo; Elo is context, not a causal attribution.

Open **Calibration** under **Legacy archive diagnostics** to see summed three-class Brier (0–2), natural-log loss and
goal mean absolute error, with sample counts. The chart compares top
outcome confidence with observed frequency in five fixed bands; empty bands
are omitted. A small sample, a good single pick or a lower score is not evidence
of improvement. This archive has no paired closing-market comparison and does
not establish a training cutoff or immutable pre-match publication history.

The cutoff filters current files. It cannot recover overwritten old corrections.
Missing results can mean an old feed, an unverifiable timestamp or a score/winner
conflict; no score is invented. European verified dates in the October 8 audit
end September 20; later result timestamps do not mean new football was played.
Women’s evidence, player minutes, player xG, commercial prices and fantasy
projections are unavailable in this source. Those missing inputs stay missing.

## Next steps

- [Read a bracket](read-a-bracket.md) — the other shape a season comes in
- [Models § season projection](../concepts/models.md#2-season-projection--monte-carlo)
