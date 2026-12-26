# Scoring

Read each score with its outcome definition, sample, time cutoff and
baseline. [Evaluation](evaluation.md) explains which records can count
toward a verified hit rate.

## The metrics

### Brier score

Mean squared error between what was said and what happened, summed over the
possible outcomes. **Lower is better. Zero is perfect.**

For a three-way match forecast (home / draw / away), a perfectly ignorant
forecaster saying 1/3 to everything scores **0.6667**. This is a reference point. A confident
error can score as high as 2.

```text
brier = mean over fixtures of  Σ_outcomes (p_outcome − actual_outcome)²
```

Brier is the site's primary metric because it is *proper* — it cannot be gamed
by shading probabilities toward the middle or toward the extremes. Stating
anything other than your true belief scores worse in expectation.

The match metric sums squared errors across three outcomes. The binary
tie metric uses one side's squared error, with .2500 for a coin flip.
Comparisons require the same outcome definition and scoring convention.

### Log loss

The negative log of the probability assigned to what actually happened,
averaged. **Lower is better.**

Log loss punishes confident mistakes far harder than Brier does — a 1% assigned
to something that happens contributes 4.6, where summed three-way Brier contributes at most 2.
It is the metric used for the bracket simulation, where the whole question is
"how much probability did you put on the team that actually lifted it".

### Accuracy (hit rate)

The share of fixtures where the highest-probability outcome was the one that
happened. **Higher is better**, and it is the weakest metric on this site.

Accuracy throws away everything about confidence. A forecaster who says 90% and
one who says 34% score identically when both pick the winner. Read it alongside the eligible count and a baseline.

### Expected calibration error (ECE)

Take every forecast, bucket them by stated probability, and compare the stated
average with the observed rate in each bucket. ECE is the weighted mean of the
gaps. **Lower is better. It is a measure of honesty, not of skill.**

ECE depends on the chosen bands and sample. It does not show the
direction of a calibration error or imply a fixed adjustment for every
forecast. Two models with the same ECE can have very different Brier scores.

---

## Calibration

**Calibration is the claim this project cares about most**, because it is the
one that makes a probability usable for anything downstream.

The test: gather every forecast that said 60–70%, and check what share of them
happened. If it is around 65%, the forecaster is calibrated in that band. Do it
per band and you have a reliability curve.

Two reasons it matters more here than the hit rate:

1. **A bracket simulation consumes probabilities, not picks.** A trophy is four
   or five rounds compounded, so a model that is 3 points overconfident per tie
   is wildly overconfident about a champion.
2. **Overconfidence is invisible in accuracy.** It shows up only when you sort
   by stated probability, which is exactly what a reliability panel does.

These are retrospective figures. The knockout split uses season numbers,
which can overlap across calendars. See the [model limits](models.md#3-knockout-tie--random-forest).

| layer | stated | happened | measured on |
|---|---|---|---|
| knockout ties | 55.1% | 55.7% | 2,141 test ties, 2013–2026 (2026-08-11) |
| knockout ties | 64.7% | 64.8% | ” |
| knockout ties | 74.3% | 74.3% | ” |
| knockout ties | 83.9% | 86.3% | ” |
| match 1X2 | — | ECE **.0099** | 43,433 walk-forward matches (2026-08-13) |

The legacy evaluation view withholds its reliability chart below 200 scored
matches. Check the count in each band even when the overall sample is large.

### The one place the season model is known to be overconfident

The older season backtest recorded an observed frequency near 69.8% for a
band centred around 80%. The isotonic correction in
`projection_calibrator.json` was fitted on the same backtest. Its fit
cannot establish improvement on unseen seasons or certify the current
saved projections.

## The floors

Compare on the same fixtures wherever possible.

| floor | what it is | where it applies |
|---|---|---|
| **Uniform** | 1/3 to each outcome — a blind three-way guess | match 1X2 |
| **Coin flip** | 50%, Brier .2500 | knockout ties |
| **Base rate** | the competition's own historical outcome frequencies | match 1X2 |
| **Always home** | back the home side every time | match 1X2 |
| **Higher-rated side** | back whoever has the better Elo — what an informed fan does for free | knockout ties |
| **Elo simulation** | an unfitted Elo run through the same bracket | trophy odds |
| **Closing line** | the bookmaker's final price, de-vigged | the five Wave A leagues |

The league gate tests three baselines. See
`reports/baselines/league_gate.json` for those historical measurements.
Other sections such as Explorer use different selection rules.

### The market is the yardstick, not the opponent

The project measures forecasting quality. Market price is a benchmark,
**not a profit target**. The 10 August 2026 market-only sample has 37,981
priced fixtures (Brier .5793, ECE .0030). Its paired sample has zero
fixtures. For a matched comparison, the 5,320-fixture holdout in
`unified_vs_dc.json` records .5757 for market prices and .5897 for
Dixon-Coles. Check source fields before assuming a price is a closing line.

In the 17,933-fixture `edge_buckets.json` study the model loses money in
every disagreement bucket where its stated probability exceeds the market's
by at least two percentage points. Two buckets in the opposite direction
have positive estimates with intervals spanning zero. The study identifies
`PSH`/`B365H` as its source, distinct from the closing fields.

## Reading a number on this site

Three questions, in order:

1. **What is the sample?** `n` is printed next to every rate. A 100% hit rate on
   4 picks is noise.
2. **What is the floor?** See the table above. The gap to the floor is the
   information, not the level.
3. **Retrospective or live?** A backtest and a published record are different
   claims — see [Evaluation](evaluation.md).

## See also

- [Models](models.md) — what is producing these probabilities
- [Evaluation](evaluation.md) — which samples to keep separate
- [Glossary](../glossary.md)
