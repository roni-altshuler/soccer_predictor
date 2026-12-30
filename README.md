<div align="center">

<img src="public/brand/pitchverse-emblem.png" width="96" height="96" alt="Pitchverse soccer ball with three connected markers" />

# Pitchverse

**Explore seven match sheets from Germany’s 2022/23 Bundesliga and 2. Bundesliga.**

[**Open the match archive**](https://roni-altshuler.github.io/soccer_predictor/) · [Köln–Bayern shot map](https://roni-altshuler.github.io/soccer_predictor/j03wmx.html#shots) · [Sources and coverage](https://roni-altshuler.github.io/soccer_predictor/sources.html)

</div>

The public site on GitHub Pages is a historical archive. It has no live scores, upcoming fixtures, forecasts or accuracy tracker.

## Köln 1–2 Bayern Munich · 27 May 2023

Jamal Musiala came off the bench to score the [89th-minute winner](https://roni-altshuler.github.io/soccer_predictor/j03wmx.html#goals). Find him under **Bench** in [Bayern’s lineup](https://roni-altshuler.github.io/soccer_predictor/j03wmx.html#lineups).

Open **All 21 shots in order** below the shot map to see each attempt and its expected goals (xG). The map lists Köln’s total both with the penalty (1.33 xG) and without it (0.56 xG).

This is the only match in the sample with a shot map, xG and substitutions. Deutsche Fußball Liga (DFL) recorded 9 shots for Köln and 12 for Bayern. Another archive differs on Bayern’s count, so the map uses only DFL events. Shot positions are approximate. There is no player tracking or footage.

Across all seven matches, the sheets cover **207 players**, starting lineups, benches, formations, coaches and venues. Five matches feature Fortuna Düsseldorf. A bench selection alone does not prove that a player appeared. These post-match records cannot establish when a lineup became public.

Adapted from DFL data · [Manuel Bassek, Robert Rein, Hendrik Weber and Daniel Memmert (2025)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11787359/) · [Attribution and changes](https://roni-altshuler.github.io/soccer_predictor/sources.html#credit) · [Source files and methodology](docs/DFL_MATCH_SHEETS.md) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

## Forecasting research and local development

The repository also contains a Next.js application, a Python service and historical experiments. The [handbook](docs/handbook/README.md) describes that application. Its routes, including `/lab` and `/accuracy`, are unavailable on GitHub Pages.

### Methods and evidence

The season model uses team ratings, form and logistic regression to estimate home win, draw and away win probabilities. A Dixon–Coles model provides scorelines. Monte Carlo simulations estimate finishing positions. Matchday and Explorer use separate forecast histories. Reconstructed tournament brackets can incorporate later rounds. [Model details](docs/handbook/concepts/models.md)

**Historical benchmark.** On [5,237 domestic matches with prices](backend/data/diagnostics/baseline_ladder.json), a Dixon–Coles model refitted monthly using earlier matches scored 0.5890 on the summed three-outcome Brier score. The market reference scored 0.5749. Lower is better. This comparison measures historical performance on that sample only.

**Forecast record.** The [25 December 2026 review](docs/handbook/concepts/published-track-record.md) found zero eligible settled forecasts, so no verified hit rate was available. Scoring requires a matched pre-kickoff forecast and evidence for the result after 90 minutes plus stoppage time. Extra time and shootouts are excluded. A generation timestamp alone cannot prove public availability. [Evaluation](docs/handbook/concepts/evaluation.md) · [Scoring](docs/handbook/concepts/scoring.md)

**Data limits.** Saved fixtures and model outputs may be stale or incomplete. Check source verification dates separately from file generation times. The DFL license covers the historical excerpt only. ESPN, FBref, football-data.co.uk and OpenFootball inputs have separate conditions. [Coverage and gaps](docs/handbook/concepts/data.md) · [Source rights](docs/SOURCE_RIGHTS.md) · [Saved artifacts](docs/handbook/reference/artifacts.md)

### Run locally

Use Node.js 20 and npm for the frontend. To inspect saved scenarios without starting the Python service, run the following from the repository root.

```bash
npm ci
npx next dev
```

Open `http://localhost:3000/lab`. Choose a fixture and a home win, draw or away win to see how the points change while the saved probabilities stay fixed. The local warehouse and trained model files are excluded from Git. Live integrations can be unavailable.

For the full development stack, stop the frontend first. On macOS or Linux, use Python 3.12 and the installed frontend dependencies.

```bash
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm run dev
```

### Check a change

```bash
npm run lint
npm run typecheck
npm test -- --ci --runInBand
npm run build
.venv/bin/python -m pytest backend/tests/ -q
```

Backend tests require the Python environment. Integration checks can skip when optional services or warehouse files are absent. [Frontend CI](.github/workflows/ci.yml) · [Backend tests](.github/workflows/test_backend.yml) · [Commands](docs/handbook/reference/cli.md)

## License and contributions

The [MIT license](LICENSE) covers the source code. Trained model artifacts are excluded. Third-party data and marks remain subject to their own terms. Use the forecasting tools for study and visualization only. Do not use them for betting or financial decisions.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)
