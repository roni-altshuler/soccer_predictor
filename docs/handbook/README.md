# Pitchverse handbook

Use this handbook to follow a season, inspect forecasts and check which
results count. [Accuracy](concepts/published-track-record.md) requires
verified timing and regulation-time evidence. The 25 December 2026 export
has **zero eligible settled games**. The historical tests and older
aggregate on Evaluation answer different questions.

> The project measures forecast quality. A market price is a benchmark.
> See [Scoring](concepts/scoring.md#the-market-is-the-yardstick-not-the-opponent)
> for differences in price sources and samples.

---

## Start here

| If you want to… | Read |
|---|---|
| Understand a single match forecast | [Read a match forecast](tutorials/read-a-match-forecast.md) |
| Follow a league across a season | [Follow a season](tutorials/follow-a-season.md) |
| Read a knockout bracket | [Read a bracket](tutorials/read-a-bracket.md) |
| Decide whether to trust any of it | [Judge the model](tutorials/judge-the-model.md) |
| Know what "Brier .593" means | [Scoring](concepts/scoring.md) |
| Look up a number's definition fast | [Glossary](glossary.md) |

New to the project entirely? [Getting started](getting-started.md) maps every
page of the site to the question it answers, in one screen.

---

## Tutorials

Task-shaped walkthroughs. Each one starts on a page of the live site and ends
with you able to read it without help.

- **[Read a match forecast](tutorials/read-a-match-forecast.md)** — 1X2, the
  scoreline grid, and which source produced them.
- **[Follow a season](tutorials/follow-a-season.md)** — projected tables, title
  and relegation odds, and why they tighten as the season runs.
- **[Read a bracket](tutorials/read-a-bracket.md)** — tie probabilities, trophy
  odds, and the seven states an edition can be in.
- **[Judge the model](tutorials/judge-the-model.md)** — how to use
  `/evaluation` and `/accuracy` to check the claims for yourself, including how
  to catch this project overstating itself.

## Concepts

The reference explanations. These are what the site's "How it works" page links
into when it stops explaining and hands over.

- **[Scoring](concepts/scoring.md)** — Brier, log loss, accuracy, ECE,
  calibration, and the baselines every number is read against.
- **[Models](concepts/models.md)** — match forecasts, season scenarios,
  knockout ties and retrospective trophy simulations.
- **[Evaluation](concepts/evaluation.md)** — compare the historical test,
  legacy aggregate, monthly picks and strict ledger.
- **[Verified record](concepts/published-track-record.md)** — which saved
  season snapshots qualify for Accuracy and why a result can be withheld.
- **[Data](concepts/data.md)** — sources, coverage, and the gaps that are left
  genuinely empty.

## Reference

- **[HTTP API](reference/api.md)** — key routes, their parameters and
  response shape.
- **[Artifacts](reference/artifacts.md)** — the JSON files the site is served
  from, field by field.
- **[Commands](reference/cli.md)** — the scripts that produce those artifacts.
- **[Glossary](glossary.md)** — one-line definitions.

---

## Checking a claim

Look up the [artifact](reference/artifacts.md) behind the number. Check
the edition, sample size, target, model version and dates of both forecast
and observation. A missing score or an unavailable source should remain
unknown. A build date does not prove that a forecast appeared before kickoff.
Keep historical benchmarks and verified outcomes separate.
