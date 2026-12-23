"""Build a compact, season-indexed archive independently of model training.

Use the release warehouse for history, and the provider's calendar years
for recent results and schedules. Calendar year != competition season.
Usage: python -m backend.scripts.build_explorer --refresh --feeds /tmp/feeds
"""
import argparse
from collections import defaultdict
from datetime import datetime, timezone
import gzip
import json
from pathlib import Path
import sqlite3
import time

from backend.scripts.explorer_model import category, forecast

DATA = Path(__file__).resolve().parents[1] / "data"
SLUGS = {"eng.1.w": "eng.w.1", "usa.1.w": "usa.nwsl", "uefa.champions.w": "uefa.wchampions",
         "uefa.euro.w": "uefa.weuro", "fifa.world.w": "fifa.wwc", "afc.asian": "afc.asian.cup",
         "uefa.conference": "uefa.europa.conf"}

# Reviewed against overlapping warehouse and feed matches with the same
# ESPN ID, score and side. Scope to competition: e.g. "Inter" in the
# warehouse can mean two different clubs in the Club World Cup.
ALIASES = {
    "eng.1": {"Bournemouth": "AFC Bournemouth"},
    "eng.2": {"Derby": "Derby County", "Blackburn": "Blackburn Rovers", "Birmingham": "Birmingham City",
              "Charlton": "Charlton Athletic", "Bolton": "Bolton Wanderers"},
    "esp.1": {"Atletico Madrid": "Atlético Madrid", "Athletic Bilbao": "Athletic Club",
              "Santander": "Racing Santander", "Deportivo La Coruña": "Deportivo"},
    "esp.2": {"Santander": "Racing Santander", "Deportivo La Coruña": "Deportivo",
              "Zaragoza": "Real Zaragoza", "Real Sociedad": "Real Sociedad II", "Andorra": "FC Andorra"},
    "fra.1": {"Rennes": "Stade Rennais", "Monaco": "AS Monaco"},
    "ger.1": {"Hoffenheim": "TSG Hoffenheim", "Borussia Monchengladbach": "Borussia Mönchengladbach"},
    "ger.2": {"Cottbus": "Energie Cottbus"},
    "ita.1": {"Inter": "Internazionale", "Roma": "AS Roma", "Frosinone Calcio": "Frosinone"},
    "ita.2": {"Frosinone Calcio": "Frosinone", "Benevento Calcio": "Benevento"},
    "ned.1": {"PSV": "PSV Eindhoven", "Feyenoord": "Feyenoord Rotterdam", "Ajax": "Ajax Amsterdam"},
    "por.1": {"Porto": "FC Porto"},
    "usa.1": {"Inter Miami": "Inter Miami CF", "Atlanta United": "Atlanta United FC",
              "Seattle Sounders": "Seattle Sounders FC"},
    "usa.1.w": {"Portland Thorns": "Portland Thorns FC", "OL Reign": "Seattle Reign FC",
                "NJ/NY Gotham FC": "Gotham FC", "Angel City": "Angel City FC"},
    "uefa.champions.w": {"Wolfsburg": "VfL Wolfsburg", "Atletico Madrid": "Atlético Madrid"},
    "concacaf.champions": {"Inter Miami": "Inter Miami CF", "Seattle Sounders": "Seattle Sounders FC"},
}
for cup in ("uefa.champions", "uefa.europa", "uefa.conference"):
    ALIASES[cup] = {old: new for league in ("esp.1", "fra.1", "ger.1", "ita.1", "ned.1", "por.1")
                    for old, new in ALIASES[league].items()}


def pair(a, b):
    try:
        if all(not isinstance(v, bool) and float(v).is_integer() and 0 <= float(v) < 1000 for v in (a, b)):
            return [int(a), int(b)]
    except (ValueError, TypeError):
        pass
    return None


def resolve_goals(score, goals):
    # Don't render partial timelines or count shootout kicks as goals.
    if score and [sum(g[1] == side for g in goals) for side in (0, 1)] == score:
        return goals
    return []


def fixture(cid, event, as_of):
    c = event["competitions"][0]
    status = c["status"]["type"]
    when = datetime.fromisoformat(event["date"].replace("Z", "+00:00")).astimezone(timezone.utc).isoformat()
    final = status.get("completed") and status.get("state") == "post"
    if not final and (status.get("name") != "STATUS_SCHEDULED" or when <= as_of):
        return None
    if final and when > as_of:
        raise ValueError("Future result")
    teams = {t["homeAway"]: t for t in c["competitors"]}
    sides = [teams["home"], teams["away"]]
    ids = [str(t["team"]["id"]) for t in sides]
    names = [t["team"]["displayName"].strip() for t in sides]
    if not all(names) or any("all-stars" in n.lower() for n in names):
        return None
    if final and (len(set(ids)) < 2 or not all(i.isdigit() for i in ids)):
        raise ValueError("Invalid team IDs")
    row = dict(cid=cid, season=int(event["season"]["year"]), id=str(event["id"]), date=when,
               home=names[0], away=names[1], badges=ids, phase=event["season"].get("slug") or "",
               venue=(c.get("venue") or {}).get("fullName"), score=None)
    if not final:
        return row
    score = pair(*(s.get("score") for s in sides))
    if not score:
        raise ValueError("Invalid score")
    stats = [{v["name"]: v.get("displayValue") for v in s.get("statistics", [])} for s in sides]
    def metric(key):
        return pair(*(s.get(key) for s in stats))
    possession = [s.get("possessionPct") for s in stats]
    possession = [float(x) for x in possession] if all(x is not None for x in possession) else []
    goals = []
    for detail in c.get("details") or []:
        team = str((detail.get("team") or {}).get("id"))
        if detail.get("scoringPlay") and not detail.get("shootout") and team in ids:
            player = (detail.get("athletesInvolved") or [{}])[0].get("displayName")
            kind = "OG" if detail.get("ownGoal") else "P" if detail.get("penaltyKick") else ""
            goals.append([detail["clock"]["displayValue"], ids.index(team), player, kind])
    shots = metric("totalShots")
    row.update(score=score, pens=pair(*(s.get("shootoutScore") for s in sides)),
               aet=status.get("name") == "STATUS_FINAL_AET", goals=resolve_goals(score, goals),
               shots=shots, target=metric("shotsOnTarget"), corners=metric("wonCorners"),
               fouls=metric("foulsCommitted"), possession=possession if abs(sum(possession) - 100) < .2 else None)
    return row


def historical(db, before):
    goals = defaultdict(list)
    for mid, kind, minute, extra, side, player in db.execute(
        "SELECT match_id, event_type, minute, added_time, team_side, player FROM match_events "
        "WHERE event_type IN ('goal','penalty_goal','own_goal') ORDER BY match_id, seq"
    ):
        suffix = f"+{extra}" if extra else ""
        goals[mid].append([f"{minute}{suffix}′", int(side == "away"), player,
                           {"own_goal": "OG", "penalty_goal": "P"}.get(kind, "")])
    for row in db.execute("""
        SELECT m.*, h.canonical_name h, a.canonical_name a,
               k.home_shootout, k.away_shootout, k.status_detail
        FROM matches m JOIN teams h ON h.team_id=m.home_team_id
        JOIN teams a ON a.team_id=m.away_team_id LEFT JOIN knockout_results k USING(match_id)
        WHERE date_utc < ? ORDER BY date_utc, match_id
    """, (before,)):
        mid, cid, day = row["match_id"], row["competition_id"], row["date_utc"]
        if "all-stars" in (row["h"] + row["a"]).lower():
            continue
        key = mid.removeprefix(f"espn_{cid}_")
        if not key.isdigit():
            key = f"{day[:10]}-{row['home_team_id']}-{row['away_team_id']}"
        year = row["season"]
        if cid in ("eng.1.w", "uefa.champions.w"):
            year = int(day[:4]) - int(day[5:7] < "07")
        if cid == "usa.1.w":
            year = int(day[:4])
        score = pair(row["home_score"], row["away_score"])
        if not score:
            continue
        aliases = ALIASES.get(cid, {})
        yield dict(cid=cid, season=year, id=key, date=day, phase=row["phase"] or "",
                   home=aliases.get(row["h"], row["h"]), away=aliases.get(row["a"], row["a"]),
                   score=score, venue=row["venue"],
                   shots=pair(row["home_shots"], row["away_shots"]),
                   target=pair(row["home_sot"], row["away_sot"]),
                   corners=pair(row["home_corners"], row["away_corners"]),
                   pens=pair(row["home_shootout"], row["away_shootout"]),
                   aet=row["status_detail"] == "AET", goals=resolve_goals(score, goals[mid]))


def feeds_for(cid, directory, years, refresh):
    slug = SLUGS.get(cid, cid)
    for year in years:
        file = directory / f"{cid}-{year}.json"
        if refresh:
            import httpx
            time.sleep(.35)
            for attempt in range(3):
                try:
                    response = httpx.get(f"https://site.web.api.espn.com/apis/site/v2/sports/soccer/{slug}/scoreboard",
                                         params={"dates": year, "limit": 1000},
                                         headers={"User-Agent": "Mozilla/5.0"}, timeout=40)
                    response.raise_for_status()
                    break
                except httpx.HTTPError:
                    if attempt == 2:
                        raise
                    time.sleep(2 ** (attempt + 1))
            file.write_bytes(response.content)
        body = json.loads(file.read_bytes())
        if body["leagues"][0]["slug"] != slug or not isinstance(body["events"], list) or len(body["events"]) >= 1000:
            raise ValueError(f"Invalid or truncated calendar {cid} {year}")
        yield from body["events"]


def pack(data):
    return json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()


def highlights(out, stamp):
    """Small matchday links that don't require a separate browser request."""
    cards = []
    for cid, kind in [("eng.1", "Match review"), ("uefa.champions", "Pre-match forecast"), ("usa.1", "MLS Cup")]:
        file = out / f"{cid}.json.gz"
        if not file.exists():
            continue
        seasons = json.loads(gzip.decompress(file.read_bytes()))
        rows = sorted((g for games in seasons.values() for g in games), key=lambda g: g["date"])
        if cid == "uefa.champions":
            game = next((g for g in rows if g.get("forecast") and not g["score"] and g["date"] > stamp), None)
        else:
            game = next((g for g in reversed(rows) if g["score"] and
                         (cid != "usa.1" or g.get("phase") == "mls-cup")), None)
        if game:
            cards.append(dict(competition=cid, label=kind, game=game))
    (out / "highlights.json").write_bytes(pack(cards))


def build(database, feeds, out, now, refresh=False):
    db = sqlite3.connect(f"file:{database}?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    feeds.mkdir(exist_ok=True, parents=True)
    out.mkdir(exist_ok=True, parents=True)
    stamp = now.isoformat(timespec="seconds")
    competitions = dict(db.execute("SELECT competition_id, name FROM competitions ORDER BY competition_id"))
    games = defaultdict(dict)
    # Keep provider history once a new calendar year rolls over.
    previous = {}
    for cid in competitions:
        path = out / f"{cid}.json.gz"
        if path.exists():
            prior = json.loads(gzip.decompress(path.read_bytes()))
            previous[cid] = {g["id"]: dict(g, season=int(year)) for year, rows in prior.items() for g in rows}
    # Never mix warehouse and provider IDs for the same calendar year.
    # Keep the original boundary even as the three-year feed window advances.
    manifest_path = out / "index.json"
    old_index = json.loads(manifest_path.read_bytes()) if manifest_path.exists() else {}
    start = old_index.get("feedStart", int(old_index.get("asOf", stamp)[:4]) - 1)
    for game in historical(db, f"{start}-01-01"):
        games[game["cid"]][game["id"]] = game
    db.close()
    for cid in competitions:
        old = previous.get(cid, {})
        # Preserve the previous forecast while a match is in progress.
        # It isn't a final and must never be advertised as an upcoming game.
        for game in old.values():
            if game["score"] and game.get("badges") and game["date"][:4] < str(now.year - 1):
                games[cid][game["id"]] = dict(game, cid=cid, phase=game.get("phase", ""))
        for event in feeds_for(cid, feeds, range(now.year - 1, now.year + 2), refresh):
            game = fixture(cid, event, stamp)
            if game:
                games[cid][game["id"]] = game
            elif event["competitions"][0]["status"]["type"].get("state") == "in":
                prior = old.get(str(event["id"]))
                if prior and prior.get("forecast") and prior["score"] is None:
                    games[cid][prior["id"]] = dict(prior, cid=cid, phase=prior.get("phase", ""), pending=True)
        for key, game in old.items():
            if game["score"] and (key not in games[cid] or games[cid][key]["score"] is None):
                raise ValueError(f"Refusing to lose completed fixture {cid}/{key}")
    rows = [m for group in games.values() for m in group.values() if not m.get("pending")]
    report = forecast(rows, stamp)
    index = []
    for cid, name in competitions.items():
        seasons = defaultdict(list)
        for g in sorted(games[cid].values(), key=lambda x: (x["date"], x["id"])):
            prior = previous.get(cid, {}).get(g["id"])
            if prior and prior.get("forecast") and g["score"] and prior["forecast"]["asOf"] < g["date"]:
                if all(prior[k] == g[k] for k in ("home", "away", "season")):
                    g["forecast"] = prior["forecast"]
            if not g.get("shots") or sum(g["shots"]) == 0:
                for k in ("shots", "target", "corners"):
                    g.pop(k, None)
            seasons[g["season"]].append({k: v for k, v in g.items()
                if k not in ("cid", "season") and (v or k == "score")})
        if not seasons:
            continue
        index.append(dict(id=cid, name=name, kind=category(cid), years=sorted(seasons, reverse=True)))
        (out / f"{cid}.json.gz").write_bytes(gzip.compress(pack(seasons), compresslevel=6, mtime=0))
    manifest = dict(asOf=stamp, feedStart=start, competitions=index, report=report, results=sum(bool(g["score"]) for g in rows))
    (out / "index.json").write_bytes(pack(manifest))
    highlights(out, stamp)
    print(len(index), "competitions,", sum(len(i["years"]) for i in index), "seasons,", manifest["results"],
          "finals,", len(rows) - manifest["results"], "fixtures,", sum("forecast" in g for g in rows), "forecasts")
    print(report)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--database", type=Path, default=DATA / "warehouse.sqlite")
    ap.add_argument("--feeds", type=Path, required=True)
    ap.add_argument("--out", type=Path, default=DATA / "explorer")
    ap.add_argument("--refresh", action="store_true")
    args = ap.parse_args()
    build(args.database, args.feeds, args.out, datetime.now(timezone.utc), args.refresh)
