# Tutorial — judge the model

## 1. Start with Accuracy

Open `/accuracy`. Check the selected competition, season and dates. Count
only settled games that pass the [eligibility rules](../concepts/published-track-record.md).
A pick needs reliable event identity, timing, training cutoff and result-period
evidence. The 25 December 2026 file contained **zero eligible settled games**.
“Not yet scored” means there is no denominator. A verified exact score needs
additional evidence.

## 2. Trace the other numbers

On `/evaluation`, identify the source before comparing percentages.
The historical 43,433-match test reports Brier .59303. The legacy aggregate
matched 1,380 results under different rules. Neither is the verified hit rate.
Individual monthly Matchday picks are a separate archive. Do not infer a
missing pick from a result or a current model output.

## 3. Check the baseline and the target

An always-home pick, historical base rates and a uniform guess are useful
league baselines. A knockout tie has two outcomes, so compare against a coin
flip or a rating-based choice. The 2,141-tie historical test reports 64.9%
accuracy against 64.3% for the higher-rated side. Overlapping competition
calendars limit the season-based split.

The [trophy simulation](../concepts/models.md#4-trophy--bracket-simulation)
also uses later round information. A reconstructed tournament cannot tell
you how often a prediction published at the start would have won.

## 4. Inspect calibration and uncertainty

Check the forecast count in each probability band. Compare its mean forecast
with the observed frequency. A few games cannot settle a small difference.
When comparing market prices, require the same fixtures and check the timing
of the price data. In `unified_vs_dc.json`, the historical paired test
on 5,320 matches reports Brier .5757 for the market and .5897 for Dixon-Coles.

## 5. Trace the source

Use [Artifacts](../reference/artifacts.md) to identify the source file.
Compare its sample, cutoff and version with the view you are reading.
The [commands](../reference/cli.md) require the corresponding historical
inputs. A rerun on newer data cannot prove what a reader saw earlier.

## Next

- [Scoring](../concepts/scoring.md) — the metric definitions in full
- [Evaluation](../concepts/evaluation.md) — how to distinguish the records
- [Artifacts](../reference/artifacts.md) — what each file contains
