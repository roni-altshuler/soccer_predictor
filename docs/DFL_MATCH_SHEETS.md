# Historical match sheets in Season explorer

The dated lineups come from **Deutsche Fußball Liga (DFL)**. Manuel Bassek, Robert Rein, Hendrik Weber and Daniel Memmert, [An integrated dataset of spatiotemporal and event data in elite soccer](https://doi.org/10.1038/s41597-025-04505-y), *Scientific Data* 12, 195 (2025). [Figshare version 1](https://doi.org/10.6084/m9.figshare.28196177.v1), published 2 February 2025, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [authors’ authorization and credit requirements](https://github.com/spoho-datascience/idsse-data#license). Retain this attribution, credit in the interface and notice of changes with the excerpt. The data license does not grant rights to crests, player photos, broadcast footage or other feeds. No affiliation or endorsement is implied.

## Basis for reuse

The [authors’ Data Records section](https://pmc.ncbi.nlm.nih.gov/articles/PMC11787359/) states “The present data set is released under a CC-BY 4.0 license with the authorization from the DFL”. The article identifies match information, events and position files, describes player registration consent in Methods, and lists xG and coordinates in the event schema. The [deposit metadata](https://api.figshare.com/v2/articles/28196177/versions/1) and [DOI registration](https://api.datacite.org/dois/10.6084/m9.figshare.28196177.v1) identify the dataset license independently of article access. No separate file terms were found for these eight XMLs.

[CC BY 4.0 legal code](https://creativecommons.org/licenses/by/4.0/legalcode.en) §2(a)(1) permits copying and sharing excerpts and adaptations. Section 4 covers applicable database rights. Section 3 requires credit, notices, a license link and disclosure of changes. Pass these on when redistributing this excerpt, without downstream restrictions. Sections 2(a)(6) and 2(b) reserve endorsement, trademark and personality rights. This register covers the data grant and makes no separate claim to any of those rights.

The excerpt was checked on 26 December 2026 UTC against the source hashes in [the offline adapter](../scripts/dfl_match_sheets.py). The seven XML match sheets carry February 2024 message dates. Only Köln–Bayern includes a locally inspected event file, recorded on 29 May 2023. The dates are later than the games. Use the sample only for reviewing completed matches. It cannot establish lineup publication timing and must stay out of forecasts, training features and published-pick evaluation.

## Visitor paths and source keys

Start at Season explorer. Choose **Köln vs Bayern · 2022/23 lineups**, or select a German competition, 2022/23, then a match with a DFL sheet. Use **Jump to match sheet** to bypass the long results list. The path for each example is `/explore?competition=<league>&season=2022&match=<match>`. The match key belongs to Explorer. Never join a DFL club to another provider by a player name or badge.

| League | Match | Date | Home – away | FT | DFL match | Figshare file |
|---|---|---|---|---|---|---|
| ger.1 | 2023-05-27-122-32 | 2023-05-27 | 1. FC Köln – FC Bayern München | 1–2 | J03WMX | [51643475](https://ndownloader.figshare.com/files/51643475) |
| ger.1 | 2023-05-27-124-35 | 2023-05-27 | VfL Bochum 1848 – Bayer 04 Leverkusen | 3–0 | J03WN1 | [51643472](https://ndownloader.figshare.com/files/51643472) |
| ger.2 | 638797 | 2022-08-26 | Fortuna Düsseldorf – SSV Jahn Regensburg | 4–0 | J03WOH | [51643478](https://ndownloader.figshare.com/files/51643478) |
| ger.2 | 638812 | 2022-09-10 | Fortuna Düsseldorf – F.C. Hansa Rostock | 3–1 | J03WOY | [51643481](https://ndownloader.figshare.com/files/51643481) |
| ger.2 | 638843 | 2022-10-15 | Fortuna Düsseldorf – 1. FC Nürnberg | 0–1 | J03WPY | [51643487](https://ndownloader.figshare.com/files/51643487) |
| ger.2 | 638873 | 2022-11-05 | Fortuna Düsseldorf – FC St. Pauli | 1–0 | J03WQQ | [51643484](https://ndownloader.figshare.com/files/51643484) |
| ger.2 | 638890 | 2022-11-11 | Fortuna Düsseldorf – 1. FC Kaiserslautern | 1–2 | J03WR9 | [51643490](https://ndownloader.figshare.com/files/51643490) |

## Scope and transformations

- Match the DFL competition, season, match, UTC date, ordered club IDs, reviewed archive aliases and regulation result. Keep home and guest roles independent of XML order. Restrict the excerpt to DFL-SEA-0001K6 and competitions DFL-COM-000001 and DFL-COM-000002. Use actual DFL kickoff time, not an archive midnight date placeholder or an earlier schedule.
- Retain provider IDs, displayed names, shirt numbers, starting status, captains, head coaches, formation numbers and venues. Shorten names using the source display form where unambiguous. Leave out additional formation descriptors, positions, personal biographies and environmental observations. Season counts include only sampled sheets through the selected game for that club, competition and edition. A bench selection is not proof of an appearance.
- The sample covers 10 clubs and 207 distinct players. There are 154 starting selections and 125 bench selections. Düsseldorf has five sheets and 28 observed players through 11 November. The other clubs have one sheet each. No complete registration list is available. The archive separately provides 306 top-flight results, 288 of 306 second-tier results for 2022/23 and 126 of 306 for 2023/24. These are incomplete team histories. Nine July 2023 opening fixtures have an explicit 2023/24 phase under the previous season key. Only the Explorer view reassigns them. Stored rows and forecast inputs stay unchanged.
- For [J03WMX events, file 51643493](https://ndownloader.figshare.com/files/51643493), sort by EventTime and derive minutes from each half’s kickoff. Keep the ten substitutions and all 21 ShotAtGoal observations, including the nested penalty. Check scorers and shooters against the players then on the pitch. Count only SuccessfulShot records that reconcile with the score progression. The disallowed goal stays out. Preserve event IDs and message dates.
- For approximate shot positions use Event X-Position and Y-Position on the 105 by 68 metre field. For the side starting on the left in each half, plot lateral 68 − y and depth 105 − x. For the other side, plot lateral y and depth x. All ten labeled corners verify the left and right edges. Both teams face the same goal. This is an event plot, with no tracking or invented movement. Check orientation again before supporting another format.
- DFL’s xG field is a shot-level estimate. Sum its supplied values before rounding and show both periods and penalty effects. Köln's 9 attempts sum to 1.3287 xG, including 0.7670 for the penalty. Bayern’s 12 sum to 1.1772. The separate season archive counts 9 and 11 shots. The definition behind that discrepancy is unresolved. Do not pool providers. No xG is supplied by this excerpt for the other six games. No causal inference about player choices or winner accuracy follows from these shots.
- ESPN and Football-Data.co.uk retain their existing source status in the [rights register](SOURCE_RIGHTS.md). This DFL excerpt does not license the underlying mixed archive. StatsBomb was excluded because its separate terms and branding requirements require review. No logos, player images, tracking files, network refreshes or registration data are added.

## Recheck locally

The adapter only reads a local folder containing the eight identified files named by file number with an XML extension, for example `51643475.xml`. The pinned hashes fail closed. Keep XML outside the repository. To validate exactly the saved excerpt, use the commands below with the local data directory in DFL_SOURCE.

```bash
python3 scripts/dfl_match_sheets.py "$DFL_SOURCE" --check
npm test -- --ci --runInBand dflMatchSheets
npm run typecheck
```

Omitting the check flag rewrites only the derived file. Stored source dates remain visible. No network call occurs during rendering or verification of these records. For any later release follow [release acceptance](RELEASE_ACCEPTANCE.md).
