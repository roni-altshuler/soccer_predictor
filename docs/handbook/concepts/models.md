# Models

Matchday, Season Explorer and league projections have distinct models and
sources. Check the recorded model version before comparing outputs. Only
[eligible season snapshots](published-track-record.md) count toward Accuracy.

| Output | Method | Main limitation |
|---|---|---|
| Matchday | Scheduled match picks, model recorded per row | Monthly archive has its own timing checks |
| Explorer | Logistic regression with ratings and form | Separate historical test and rolling forecast file |
| Season | Logistic match probabilities and Monte Carlo projections | Depends on result and schedule coverage |
| Knockout | Random forest for advancement, bracket simulation for trophies | Completed brackets can incorporate later information |

## 1. Match outcome — Dixon-Coles

A Poisson goal model with the classic Dixon-Coles low-score correction. Each
club carries an attack and a defence coefficient; the pair of fitted scoring
rates for a fixture generates a full scoreline grid, and the 1X2 probabilities
are read off that grid.

**Why this and not the neural network.** A 75-feature neural stack was trained,
retrained on a repaired corpus, and scored against Dixon-Coles on 5,320 paired
fixtures (2026-08-10):

| forecaster | Brier | log loss | accuracy |
|---|---|---|---|
| Market price | **.5757** | .9680 | .5387 |
| Dixon-Coles | .5897 | .9896 | .5226 |
| Neural stack, 75 features | .5925 | .9924 | .5205 |
| Constant base rate | .6526 | 1.0777 | .4312 |

The difference between the two challengers is +.0028 in Dixon-Coles' favour,
95% CI [−.0015, +.0070]. The confidence interval includes zero. These figures describe a historical
comparison rather than the performance of every current forecast.

### The 1X2 and the scoreline grid are reconciled

For the saved season forecasts, the logistic model produces outcome
probabilities. A numerical solver then fits two goal rates to bring the
Dixon-Coles score distribution into agreement with those probabilities.
Check the fixture's `coherence_gap` for any residual difference.

### What the model looks at

The saved season model uses `elo_*` and `form_*` features.

Measured and **dropped**, each scored on unseen matches: referee, rest days,
head-to-head history, venue records, attendance, kickoff time. Referee was the
expensive one — it required a 207,000-fixture scrape to make the question
askable outside England — and the answer was still no.

Market features (the odds themselves) *do* help, by −.0102 Brier, and **cannot
serve**: the live inference path has no closing price at prediction time. A
feature in the trained vector that the serving path cannot populate is the
single most dangerous bug in this codebase — it once took live Brier from .5801
to .6561, below a constant base rate, while every holdout number looked fine.

**Adding all 53 candidate features degraded Brier by .0052.** Feature count is
not quality.

---

## 2. Season projection — Monte Carlo

The 25 December 2026 season file uses 20,000 simulations. These begin with
the points already earned, then simulate the remaining fixtures on file.
The league page's interactive simulator is separate and can use a different
schedule, model and run count.

Three decisions that must not be casually changed:

**One strength offset per club, held for the whole season.** Simulating from
point estimates and compounding them 34 times gave Bayern 93.3%, PSG 88.1%,
Inter 83.4% — against market prices near 70/70/30. Within-season Elo drift over
3,583 team-seasons has **sd 45.3 points**, and that error is *correlated across
all of a club's fixtures*, so more simulations cannot average it away. Drawing
the offset once per club per simulation fixes it: Bayern 71.3%, City 38.6%,
Barcelona 48.7%. Per-match probabilities stay unperturbed.

**No season-boundary regression to the mean.** Tested and rejected: +.00150
Brier at 0.25 shrinkage, +.00394 at 0.40, +.00796 at 0.60 — significantly worse
at every level. A surprising ordering is the measured model's output. Ratings
are not tuned because a table looks wrong.

**Every competition seeds its own RNG** from `sha256(competition_id)`. One
shared generator consumed in dictionary order meant that adding a league moved
Manchester City by a point with nothing about the Premier League having
changed. Two full runs are now byte-identical.

### Result and schedule dates

Check the training cutoff and the schedule receipt independently of the
build date. A failed provider refresh can leave a new file using retained
fixtures. Missing matches affect the projection.

### Grouped leagues are not the same object

The 2026 MLS regular-season file reports observed conference standings
after 510 games. The Supporters’ Shield, a conference finish and winning
MLS Cup are different targets. The 2027 Sprint calendar in Explorer has
14 scheduled games per club. The 34-game 2026 assumptions cannot be carried
over to Sprint or used to identify the 2027–28 edition.

Passing the match gate does not earn a projected table. A single-table
simulation assumes a double round robin; Liga MX runs at 50% of one
(Apertura/Clausura) and Argentina at 57%. Both are held with that reason
recorded — the model is fine, the competition is not a single table.

---

## 3. Knockout tie — random forest

**A knockout tie has two outcomes.** Roughly a quarter of league matches
are drawn in the historical sample. A knockout tie instead asks which side
advances, including the competition's tiebreakers.

The 11 August 2026 benchmark covers 2,141 test ties across 14 competitions
from 2013–2026. It groups by season number. Different calendars overlap,
so that split alone cannot guarantee every training outcome was available
before its test match.

| | accuracy | Brier (binary) |
|---|---|---|
| Coin flip | 50.0% | .2500 |
| Higher-rated side advances | 64.3% | .2381 |
| **Random forest over tie features** | **64.9%** | **.2175** |

Logistic .2182, HGB .2195, XGBoost .2281 — the forest wins. Read the ladder as
a *gap*, not as levels: adding nine minnow-heavy competitions raised absolute
Brier for everything (the baseline moved .2308 → .2381) while the model's edge
over "back the better-rated side" grew from .0175 to **.0206**.

See [historical calibration bands](scoring.md#calibration).

### Rules this layer lives by

- **Bracket depth is counted, never parsed.** `second-round` is the round of 32
  in the Europa League and the round of 16 at the 1998 World Cup. The round is
  derived from `2 × (ties in it)`. Any code mapping a phase string to a bracket
  position is wrong in the seasons nobody checks.
- **Ratings are post-match values timestamped at kickoff**, and a tie reads the
  last entry strictly earlier. Storing pre-match values instead looks
  equivalent and silently runs every feature one game stale.
- **A one-legged tie inside a two-legged round is a hole, not a format.**
  Resolved on the single scoreline it names the wrong team about half the time,
  so it is flagged and dropped.
- **Whether a tournament is live is a question about fixtures, never about
  resolution.** A tie is also winner-less when a leg is missing from the data —
  six such holes once made a finished Champions League report as still running
  with live-looking title odds.
- **`validate_progression` is the integrity gate**: does the team the resolver
  says advanced actually appear in the next round? Currently 99.6% over 2,442
  ties. A wrong away-goals branch trains the model on the losing side and is
  otherwise invisible.

---

## 4. Trophy — bracket simulation

The 11 August 2026 backtest used 20,000 simulations per tournament for
**85 retrospective reconstructions**. The separate 13 August tournament
file used 8,000. The simulator reconstructs the draw from actual pairings.
It uses the date of each round to look up ratings, form, rest and head-to-head
history. Later rounds can therefore use information unavailable at the start.
The opening round date cannot certify a saved pre-tournament forecast.

| | log loss on the actual champion | top-ranked team won |
|---|---|---|
| Uniform over the field | 2.5606 | — |
| Elo simulation (unfitted) | 2.1453 | 22.4% |
| **This model** | **1.9686** | **31.8%** (top 3: 63.5%) |

**Only the drawn round is a bracket.** When the round of 16 is published and the
quarter-finals do not exist yet, the tree is genuinely unknown; later rounds are
paired at random and that assumption is printed on the page. CONMEBOL in fact
seeds from the round of 16, so the real spread there is slightly tighter than
the simulation's.

---

## Versioning

`services/forecast/version.py`. Two halves: `2026.08.1` is human-facing and
bumped deliberately, `+27734fb2` is a hash of the configuration that
*determines* a forecast — features, shock sd, simulation count, league scope,
Elo settings. A release string someone has to remember to bump fails silently;
the hash cannot. Reordering features is not a change; adding one is.

## See also

- [Scoring](scoring.md) — what the numbers above mean
- [Evaluation](evaluation.md) — how they are checked
- [Data](data.md) — what the models are fitted on
