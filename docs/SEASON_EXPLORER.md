# Season explorer

`/explore` combines a season browser with one match review at a time. The team trail runs chronologically. Wins and losses include shootouts, while the statistical model scores the match before penalties. The playoff filter includes completed and upcoming knockout games. Team probability history uses the last published snapshot at each game count. Results elsewhere and model updates can both change those numbers.

Useful routes include [the 2022 World Cup final](/explore?competition=fifa.world&season=2022&match=633850), [the 2026 MLS playoffs](/explore?competition=usa.1&season=2026&view=knockout) and [upcoming Champions League matches](/explore?competition=uefa.champions&view=fixtures). Season numbers are provider editions, typically the start year. Seasons only appear once the provider publishes games. Some early seasons are incomplete.

## Rebuild

The daily GitHub Actions workflow downloads the latest release warehouse, reads it in read-only mode, and refreshes ESPN scoreboards for the previous, current and following calendar years. Use a checkout containing the last published archive to retain recorded forecasts and rolled-over provider results.

```sh
gh release download models-latest --pattern warehouse.sqlite.gz --dir /tmp/pitchverse
gunzip /tmp/pitchverse/warehouse.sqlite.gz
python -m backend.scripts.build_explorer --refresh --feeds /tmp/pitchverse/feeds --database /tmp/pitchverse/warehouse.sqlite
python -m unittest backend.tests.test_explorer
```

Omit `--refresh` to reuse the downloaded feeds. The archive has a manifest and a compressed JSON file per competition. The Next.js server loads the requested competition and sends one edition to the client. An unavailable feed, a truncated calendar, or a missing previous final stops publication. Check the provider response before accepting deletions or identity changes. The process never trains on placeholders, forecasts or shootout kicks.

## Model and evidence

Explorer 1 uses multinomial logistic regression with opponent-adjusted Elo differences, goal-difference form, inactivity decay and competition context. Elo and form update after each UTC day. The fit excludes results on the build date. Each test year is predicted using a fit from earlier years and ratings updated with prior days. The comparison uses smoothed historical outcome frequencies per competition. A competition type must have at least 200 evaluated games and beat this baseline on both multiclass Brier score and log loss. Future fixtures need two resolved opponents with at least four weighted games each.

The comparison is a retrospective screen, including the data used to decide whether to offer forecasts. It does not establish superiority over the existing Matchday or Forecast Lab models. The model treats international matches and finals as neutral, uses team names with reviewed competition-specific aliases, and lacks contemporary injury and lineup data. Historic coverage, cross-competition name variation and partial editions affect estimates. The next validation step is a prospective comparison against those models on the same fixtures and kickoff cutoffs, with calibration by competition.

For a completed fixture, the archive retains the previous explorer forecast only for matching teams, event, season and a pre-kickoff timestamp. A verified Matchday record with matching event, date, teams and final score takes display priority. Unrecorded historical forecasts stay empty. Matchday's own record remains separate.

## Verify

Run `npm test -- --runInBand`, `npm run typecheck` and `npm run build`. With a production server listening on port 3156, run `node scripts/season_explorer_audit.mjs` for desktop and mobile interactions. Set `BASE_URL` to use another local port.
