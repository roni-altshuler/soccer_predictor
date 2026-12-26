<div align="center">

<img src="public/brand/pitchverse-emblem.png" width="96" height="96" alt="Pitchverse soccer ball with three connected forecast markers" />

# Pitchverse

**Check a match forecast and see how a win, draw or loss could change the league table.**

[Matchday](https://pitchverse.vercel.app/) · [Forecast Lab](https://pitchverse.vercel.app/lab) · [Accuracy](https://pitchverse.vercel.app/accuracy) · [Handbook](docs/handbook/README.md)

</div>

**[Köln 1–2 Bayern Munich · 27 May 2023](https://pitchverse.vercel.app/explore?competition=ger.1&season=2022&match=2023-05-27-122-32)**

Select **Jump to match sheet**, then **Shot map & expected goals**. Turn on **Exclude penalties** to see Köln’s expected goals (xG) drop from 1.33 to 0.56.

Seven archived match sheets from Germany’s 2022/23 Bundesliga and 2. Bundesliga cover 207 players. Only Köln–Bayern includes a shot map. It shows 21 shots with approximate locations and DFL xG. The separate season archive counts 20 attempts. The sample excludes live rosters, player tracking and footage.

Adapted from Deutsche Fußball Liga (DFL) data · [Bassek et al. (2025)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11787359/) · [Source files and changes](docs/DFL_MATCH_SHEETS.md) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

> **Public forecast record · 25 December 2026 snapshot**
>
> **Zero settled forecasts qualified for a verified hit rate.** The [released ledger](https://github.com/roni-altshuler/soccer_predictor/blob/92c52880420ae14772c0df53d9fd37cd30573c73/backend/data/evaluation/track_record.json) contains 5,041 unverified entries and 93 games without a matched forecast.

## Try a match

Open [`/lab`](https://pitchverse.vercel.app/lab), choose a fixture and select a home win, draw or away win. The points scenario changes while the saved probabilities stay fixed. Check the model date before interpreting them.

- **Matchday and Explorer** show fixtures, results and saved forecasts where available. Competition, season and event coverage vary.
- **League coverage** includes the Premier League, La Liga, Bundesliga, Serie A, Ligue 1 and MLS. The scheduled Matchday forecast job covers those five European leagues.
- **Tournament brackets** show chances of advancing separately from match outcomes. The saved Champions League, Europa League and Conference League brackets run through 2025–26. Reconstructed brackets can use later-round information.

## How to read the numbers

The season model uses team ratings, form and logistic regression to estimate home, draw and away probabilities. A Dixon–Coles score model provides scorelines. Monte Carlo simulations produce distributions of finishing positions. Matchday and Explorer use separate forecast histories. [Model details](docs/handbook/concepts/models.md)

**Historical benchmark.** On [5,237 domestic matches with prices](backend/data/diagnostics/baseline_ladder.json), a Dixon–Coles model refitted monthly using earlier matches scored 0.5890 on the summed three-outcome Brier score. The market reference scored 0.5749. Lower is better. This comparison measures historical performance on that sample only.

**Verified accuracy.** Each counted game needs a matching forecast saved before verified kickoff and evidence for the result after 90 minutes plus stoppage time. Extra time and shootouts are excluded. A generation time alone cannot prove when a forecast was public. Legacy results and retrospective tests stay separate. [Eligibility rules](docs/handbook/concepts/published-track-record.md) · [Evaluation](docs/handbook/concepts/evaluation.md) · [Scoring](docs/handbook/concepts/scoring.md)

## Data and limitations

ESPN supplies fixtures, scores and match details. FBref provides schedule and historical inputs. Historical results and prices also come from football-data.co.uk. OpenFootball supplies historical results for rebuilds. Availability and permitted uses vary by source.

The [schedule check in the public release](https://github.com/roni-altshuler/soccer_predictor/blob/92c52880420ae14772c0df53d9fd37cd30573c73/backend/data/predictions/season_refresh_status.json) stopped after an HTTP 403. It lists 11 August 2026 as the last verified date for all six leagues. [Schedule updates in this repository](backend/data/predictions/season_refresh_status.json) can be newer than the website. Check the forecast date before using a fixture.

[Coverage and gaps](docs/handbook/concepts/data.md) · [Source rights](docs/SOURCE_RIGHTS.md) · [Saved artifacts](docs/handbook/reference/artifacts.md)

## Run locally

Use Node.js 20 and npm for the frontend. To inspect saved forecasts without starting the Python service, run the following from the repository root.

```bash
npm ci
npx next dev
```

Open [localhost:3000/lab](http://localhost:3000/lab). The local warehouse and trained model files are excluded from Git. Live integrations can be unavailable.

For the full development stack, stop the frontend first. On macOS or Linux, use Python 3.12 and the installed frontend dependencies.

```bash
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm run dev
```

## Check a change

```bash
npm run lint
npm run typecheck
npm test -- --ci --runInBand
npm run build
.venv/bin/python -m pytest backend/tests/ -q
```

Backend tests require the Python environment. Integration checks can skip when optional services or warehouse files are absent. [Frontend CI](.github/workflows/ci.yml) · [Backend tests](.github/workflows/test_backend.yml) · [Commands](docs/handbook/reference/cli.md)

## License and contributions

The [MIT license](LICENSE) covers the source code. Trained model artifacts are excluded. Third-party data and marks remain subject to their own terms. Use these forecasts for study and visualization only. Do not use them for betting or financial decisions.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)
