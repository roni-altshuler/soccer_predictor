# Tutorial — read a bracket

**You will need:** `/tournaments`, then any competition.

Read status labels as of the bracket file's generation time. Use
`/explore` for the latest results available in the separate season archive.

## 1. Pick a competition, then a season

The picker leads with the competitions most people came for — Champions League,
Europa League, World Cup, Euros, Copa América — and then everything else. Under
it, the seasons of that competition, newest first.

The page opens on the edition the artifact marks as *current*, which is not
always the newest season on file: a competition whose next edition already has
one qualifying tie played would otherwise open on a tournament that has barely
started.

## 2. The seven states

These states describe what the saved file contained when generated.
The 13 August 2026 artifact still marked Libertadores and Sudamericana as
upcoming. The December Explorer files contain their November finals.

| State | Meaning in the saved file |
|---|---|
| `in_progress` | Some ties were settled and the remaining bracket was simulated |
| `upcoming` | The drawn round was marked pending |
| `awaiting_fixtures` | Fixtures existed but no knockout bracket was available |
| `awaiting_draw` | A full draw was unavailable |
| `completed` | Finished edition with a retrospective simulation |
| `not_reconstructed` | Results existed but the tree could not be reconstructed |
| `insufficient_history` | Too few earlier ties to train the classifier |

## 3. Reading a tie

Each tie shows both sides and, if undecided, a probability that one of them
advances. A settled tie shows the score and the winner and **no probability** —
a percentage next to a finished tie would read as a forecast of something
already known.

A random pick between the two sides has **50%** expected accuracy.
Tie-break rules vary by competition and season. In the historical test of
2,141 ties, the random forest picked the advancing team in 64.9% of cases.
Picking the higher-rated team gave 64.3%. See the
[comparison baselines](../concepts/scoring.md#the-floors).

The [historical calibration bands](../concepts/scoring.md#calibration)
describe tests grouped by season. Competitions overlap in calendar time,
so training on earlier season labels cannot by itself prove pre-event timing.

## 4. Reading trophy odds

The 13 August file used 8,000 simulations per edition. The separate
85-tournament backtest used 20,000 and ranked the eventual champion first
in 31.8% of cases, compared with 22.4% for the highest-rated team.

**Completed editions are retrospective reconstructions.** The simulation
uses actual pairings and can use Elo and form from later rounds. Its
`forecast_from` date identifies the opening round. It cannot establish
which probabilities were saved or available then. Keep these numbers
separate from [verified match results](../concepts/published-track-record.md).

## 5. Reading the board

**The board is drawn at full size.** It picks the widest layout that fits your
screen without shrinking anything — both halves mirrored around the final where
there is room, otherwise a single left-to-right flow — and pans, with a round
navigator above it, when neither fits. If you want the whole shape at once,
*Fit on screen* scales it down; that is a choice you make rather than one
imposed on you.

**An empty box says who it is waiting for.** A slot nobody has reached yet reads
*Winner of Arsenal / Real Madrid*, or names the club that has already come
through where the next round has not been drawn.

**A club that went out is struck through**, crest faded, on the tie that
eliminated it. It is marked there and not on the earlier rounds it won — a line
through a team on a card whose result it won would say the opposite of what
happened. So reading down a round, the names that are neither crossed nor faded
are the ones still in it.

**Point at any tie to trace its route.** The rest of the board dims and what is
left is that team's remaining path to the final. Who could still meet whom is
the only reason to draw a bracket rather than list the rounds, and this is that
question asked directly. Keyboard focus does the same.

## 6. Opening a tie

**Click any tie and you get the match behind it** — the timeline, the full
commentary, both team sheets in their real shapes with the bench, the match
statistics, the head-to-head record and each side's recent form. A two-legged
tie shows both legs.

Two things on that page come from different places, and the page keeps them
apart:

| | source | when it is missing |
|---|---|---|
| who played, the round, the model's price on the tie | our own forecast artifact | unavailable if the artifact or edition is missing |
| timeline, commentary, lineups, stats, head-to-head | ESPN, live | the page says so and keeps the tie |

The join between them is by **name and date**, because the forecast artifact
carries no match id. That is the join this project measured at 68.9% once
before, so it was measured again here before anything was built on it: **99.2%
over 520 ties** across all fourteen competitions. The four that do not resolve
say so rather than opening a fixture that might be the wrong one.

**Players are shirt numbers, not faces.** Portraits are licensed data; ESPN has
a headshot for one player in forty-six, and a grid of grey silhouettes is not a
lineup. The number is on the actual shirt.

**It is the same card a league fixture opens.** A World Cup final and a Tuesday
night in the Premier League are laid out identically — same header, same tabs in
the same order, our forecast in the same slot inside the card. The only thing a
knockout adds is the strikethrough on the club that went out, because only a
knockout has one. Nothing here should need learning twice.

## Next

- [Models § knockout tie](../concepts/models.md#3-knockout-tie--random-forest)
- [Judge the model](judge-the-model.md)
