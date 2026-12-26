# Getting started

## Where to start

| Page | What to check |
|---|---|
| **Matchday** (`/`) | Fixtures and saved match picks where available |
| **Season Explorer** (`/explore`) | Competition, edition, team, stage, results and future schedules |
| **Leagues** (`/leagues`) | Standings, schedule status, club comparisons and match evidence |
| **Forecast Lab** (`/lab`) | Season-model probabilities and hypothetical points swings |
| **Tournaments** (`/tournaments`) | Archived brackets and simulations. Check the edition and snapshot date. |
| **Evaluation** (`/evaluation`) | Retrospective benchmarks and the separate legacy aggregate |
| **Accuracy** (`/accuracy`) | Eligible saved season forecasts with verified pre-event timing and regulation results |

## Before reading a percentage

1. **Identify the target.** A league match has three possible outcomes.
   A knockout tie has two. Compare like with like on the same fixtures.
2. **Check calibration.** Among many forecasts near 60%, how often did the
   event occur? Read the sample size alongside each [band](concepts/scoring.md#calibration).
3. **Check timing.** The 43,433-match walk-forward result is historical.
   The legacy aggregate uses less stringent evidence. Monthly picks stay
   separate. As of 25 December 2026 there were no eligible settled games
   in [Accuracy](concepts/published-track-record.md). An empty denominator
   has no hit rate. See [Evaluation](concepts/evaluation.md).

## Running it yourself

```bash
git clone git@github.com:roni-altshuler/soccer_predictor.git
cd soccer_predictor
python -m venv .venv
.venv/bin/pip install -r requirements.txt
npm ci
npm run dev            # frontend on :3000, API on :8000
```

The site serves committed JSON artifacts, so a fresh checkout renders without a
database. Regenerating those artifacts needs the warehouse — see
[Commands](reference/cli.md).

## Next

- Reading the football: [Read a match forecast](tutorials/read-a-match-forecast.md)
- Reading the evidence: [Judge the model](tutorials/judge-the-model.md)
- Looking a term up: [Glossary](glossary.md)
