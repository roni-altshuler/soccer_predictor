# Tutorial — read a match forecast

Open a match from **Matchday** (`/`) or inspect a saved season forecast in
**Forecast Lab** (`/lab`). The old `/season/fixture/<uid>` page redirects
to the league directory. Check the source and timestamp next to a number.

## 1. The three numbers

```
Arsenal            Draw            Chelsea
  47%              27%              26%
```

This example gives probabilities for a home win, a draw and an away win
in regulation time. A displayed total can differ slightly from 100% due
to rounding. The top pick is Arsenal. In a separate retrospective test,
the model's top choice was correct in about 52% of 43,433 matches.
[Accuracy](../concepts/published-track-record.md) has its own eligibility
rules. Explorer's model includes extra time and excludes shootouts.

Two things to hold on to:

- **27% for a draw is not a low number.** About a quarter of league matches end
  level. A model that never gives the draw meaningful probability is not being
  bold, it is being wrong.
- **A 47% favourite has a 53% chance of drawing or losing.** That is what 47% means. Over a
  season, favourites at that level should win a little under half the time, and
  if they win 70% of the time the model is *under*confident, which is also an
  error.

## 2. The scoreline grid

Below the three numbers is a distribution over exact scores — 1-0, 2-1, 0-0 and
so on. The top scoreline is usually somewhere between 8% and 15%, which is
worth sitting with: the single most likely exact result of a football match is
an event that happens about one time in eight.

The saved season model fits goal rates so its full scoreline distribution
approximates the logistic model's three probabilities. The few most likely
scores shown in the interface cover only part of the distribution.

## 3. Check the source

- A saved **Matchday** pick comes from a monthly archive. Its dated record
  may be accompanied by later result information.
- The **Lab** reads a season forecast. Matching a revised calendar date
  changes the schedule shown, without recomputing probabilities.
- A calculation made when viewing a match cannot establish what was known
  before kickoff. Never use it to fill a missing historical pick.

## 4. Read the evidence

Look up [how the models work](../concepts/models.md#1-match-outcome--dixon-coles)
and [which results count](../concepts/evaluation.md). Calibration depends on
the sample. Check the number of forecasts in a probability band before
drawing conclusions.

## Next

- [Follow a season](follow-a-season.md) — what happens when you aggregate 380
  of these
- [Judge the model](judge-the-model.md) — checking the claims above yourself
