"""Offline adapter for a fixed CC BY 4.0 DFL excerpt. See docs/DFL_MATCH_SHEETS.md."""
import argparse
import gzip
import hashlib
import json
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "src/data/dfl-match-sheets.v1.json"
# Figshare version 1. Pin both identity and bytes before parsing any supplied XML.
DIGESTS = {
    51643472: "5490286436c86e6f80a538d2b1b379d0efd016e0defcaf594bc59d9ef5079f4c",
    51643475: "a884728647a564cf8b20e5223a1d04a5da6f6725e1e506c8651505327c197ba9",
    51643478: "f23b3ee13b988b1ff9a0bce438c416dac47e71355bbc7ee1dab21aaf3e33c18c",
    51643481: "4c497fac683eee8292901c18ca02c0be1d9609d0b9d4bd8aa092c61f9e0b19e9",
    51643484: "e976aa0c5dba862cfa898ea57ec226efce9d1bc04b23b8d775908db86aa6fa41",
    51643487: "566dd5e4c86e124ab90fcdba51100881f0436e22afa71832945a451a2d95a420",
    51643490: "429b584e89df3e3e8b81f4bd0d004b38bd0b4298bb390b8fb43efccb60963e01",
    51643493: "6f9741ea62e9dee35b604942e1dad2ac0a4dc3fce14ef2f3858aa12b74dafe00",
}
# Explicit fixture and club identities. Match date and score alone collide on 27 May.
BRIDGE = {
    "J03WN1": ("ger.1", "2023-05-27-124-35", "00000S", "VfL Bochum", "00000B", "Bayer Leverkusen"),
    "J03WMX": ("ger.1", "2023-05-27-122-32", "000008", "FC Cologne", "00000G", "Bayern Munich"),
    "J03WOH": ("ger.2", "638797", "00000P", "Fortuna Düsseldorf", "000011", "SSV Jahn Regensburg"),
    "J03WOY": ("ger.2", "638812", "00000P", "Fortuna Düsseldorf", "00000Q", "Hansa Rostock"),
    "J03WPY": ("ger.2", "638843", "00000P", "Fortuna Düsseldorf", "000005", "1. FC Nürnberg"),
    "J03WQQ": ("ger.2", "638873", "00000P", "Fortuna Düsseldorf", "00000H", "St. Pauli"),
    "J03WR9": ("ger.2", "638890", "00000P", "Fortuna Düsseldorf", "00000I", "Kaiserslautern"),
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def source(folder, number):
    with (folder / f"{number}.xml").open("rb") as f:
        raw = f.read(800001)
    require(hashlib.sha256(raw).hexdigest() == DIGESTS[number], f"Unexpected file {number}")
    doc = ET.fromstring(raw)
    require(doc.get("TransmissionComplete") == "true", "Incomplete source")
    return doc


def person(node):
    a = node.attrib
    name = a["Shortname"]
    if ". " in name:
        name = f"{a['FirstName']} {a['LastName']}"
    return {"id": a["PersonId"], "name": name}


def club(doc, role, code, archive_name):
    team, = doc.findall(f".//Team[@Role='{role}']")
    coach, = team.findall(".//Trainer[@Role='headcoach']")
    require(team.get("TeamId") == "DFL-CLU-" + code, "Unexpected club")
    players = []
    for p in team.iter("Player"):
        require(p.get("Starting") in ("true", "false"), "Missing selection status")
        players.append(dict(person(p), number=int(p.attrib["ShirtNumber"]),
                            start=p.get("Starting") == "true", captain=p.get("TeamLeader") == "true"))
    require(sum(p["start"] for p in players) == 11, "Incomplete XI")
    require(len(set(p["number"] for p in players)) == len(players), "Repeated number")
    return dict(id=team.attrib["TeamId"], name=team.attrib["TeamName"], explorer=archive_name,
                coach=person(coach), formation=team.attrib["LineUp"].split()[0],
                players=sorted(players, key=lambda p: p["number"]))


def highlights(doc, sheet):
    """Use event times relative to period starts, never file order or tracking."""
    require(doc.get("DataStatus") == "postmatch", "Unexpected event status")
    events = doc.findall("Event")
    require(all(e.get("MatchId") == sheet["id"] for e in events), "Wrong match")
    require(len({e.attrib["EventId"] for e in events}) == len(events), "Duplicate event")

    def time(e):
        return datetime.fromisoformat(e.attrib["EventTime"])

    periods = []
    for section, offset in (("firstHalf", 0), ("secondHalf", 45)):
        start, = [e for e in events if e.find(f"KickOff[@GameSection='{section}']") is not None]
        end, = [e for e in events if e.find(f"FinalWhistle[@GameSection='{section}']") is not None]
        periods.append((time(start), time(end), offset, start[0].attrib["TeamLeft"]))
    def coordinates(event, team, left_team):
        # With both goals facing upward a left corner must render at width zero.
        x = float(event.attrib["X-Position"])
        y = float(event.attrib["Y-Position"])
        return (68 - y, 105 - x) if team == left_team else (y, x)

    corners = [e for e in events if e.find("CornerKick") is not None]
    require(len(corners) == 10, "Unexpected corner coverage")
    for corner in corners:
        direction, = [left for start, end, _, left in periods if start <= time(corner) <= end]
        edge = {"left": 0, "right": 68}[corner[0].attrib["Side"]]
        require(coordinates(corner, corner[0].attrib["Team"], direction) == (edge, 0),
                "Pitch orientation differs from labeled corner")

    active = {t["id"]: {p["id"] for p in t["players"] if p["start"]} for t in sheet["clubs"]}
    bench = {t["id"]: {p["id"] for p in t["players"] if not p["start"]} for t in sheet["clubs"]}
    scores = [0, 0]
    rows = []
    for e in sorted(events, key=time):
        sub = e.find("Substitution")
        shot = e.find(".//ShotAtGoal")  # Also include nested penalty attempts.
        if sub is None and shot is None:
            continue
        period, = [p for p in periods if p[0] <= time(e) <= p[1]]
        start, _, offset, left_team = period
        minute = offset + int((time(e) - start).total_seconds() // 60) + 1
        row = dict(id=e.attrib["EventId"], time=e.attrib["EventTime"], minute=minute,
                   half=1 if offset == 0 else 2)
        if sub is not None:
            team, entering, leaving = [sub.attrib[k] for k in ("Team", "PlayerIn", "PlayerOut")]
            bench[team].remove(entering)
            active[team].remove(leaving)
            active[team].add(entering)
            row.update(club=team, player=entering, off=leaving)
        else:
            team, shooter = shot.attrib["Team"], shot.attrib["Player"]
            require(shooter in active[team], "Shooter not on pitch")
            require(left_team in active, "Unknown direction")
            xg = float(shot.attrib["xG"])
            require(0 <= xg <= 1, "Missing or invalid xG")
            # Normalize the Event position to one attacking end, not a tracking frame.
            width, depth = coordinates(e, team, left_team)
            require(0 <= width <= 68 and 0 <= depth <= 35, "Shot outside displayed area")
            outcome = {"ShotWide": "Wide", "BlockedShot": "Blocked", "SavedShot": "Saved",
                       "ShotWoodWork": "Woodwork", "SuccessfulShot": "Goal"}[shot[0].tag]
            row.update(club=team, player=shooter, outcome=outcome, xg=xg,
                       position=[round(width, 2), round(depth, 2)], penalty=e.find("Penalty") is not None)
            if outcome == "Goal":
                scores[list(active).index(team)] += 1
                require(shot[0].get("CurrentResult") == ":".join(map(str, scores)), "Unexpected goal")
                row.update(score=scores.copy())
        rows.append(row)
    require(scores == sheet["result"] and len(rows) == 31, "Incomplete event excerpt")
    require(sum("xg" in r for r in rows) == 21, "Unexpected shot coverage")
    return dict(file=51643493, recorded=doc.attrib["MessageTime"], rows=rows)


def extract(folder):
    sheets = []
    for number in DIGESTS:
        if number == 51643493:
            continue
        doc = source(folder, number)
        info = doc.find("MatchInformation/General").attrib
        venue = doc.find("MatchInformation/Environment").attrib
        game = info["MatchId"]
        competition, key, home_id, home, away_id, away = BRIDGE[game.removeprefix("DFL-MAT-")]
        require(info["CompetitionId"] == "DFL-COM-00000" + competition[-1], "Competition mismatch")
        require(info["Season"] == "2022/2023" and info["SeasonId"] == "DFL-SEA-0001K6", "Season mismatch")
        teams = [club(doc, "home", home_id, home), club(doc, "guest", away_id, away)]
        require([x["id"] for x in teams] == [info["HomeTeamId"], info["GuestTeamId"]], "Side mismatch")
        ids = [p["id"] for t in teams for p in t["players"]]
        require(len(set(ids)) == len(ids), "Duplicate player")
        date = datetime.fromisoformat(info["KickoffTime"]).astimezone(timezone.utc).date().isoformat()
        result = list(map(int, info["Result"].split(":")))
        with gzip.open(ROOT / f"backend/data/explorer/{competition}.json.gz") as f:
            fixture, = [g for g in json.load(f)["2022"] if g["id"] == key]
        require((fixture["date"][:10], fixture["home"], fixture["away"], fixture["score"]) ==
                (date, home, away, result), "Fixture mismatch")
        sheet = dict(id=game, competition=competition, competitionId=info["CompetitionId"],
                     year=2022, seasonId=info["SeasonId"], match=key, matchday=int(info["MatchDay"]),
                     kickoff=info["KickoffTime"], result=result, venue=venue["StadiumName"],
                     venueId=venue["StadiumId"], file=number, recorded=doc.attrib["MessageTime"], clubs=teams)
        if game == "DFL-MAT-J03WMX":
            require((venue["PitchX"], venue["PitchY"]) == ("105.00", "68.00"), "Wrong pitch scale")
            sheet["events"] = highlights(source(folder, 51643493), sheet)
        sheets.append(sheet)
    require(len({s["id"] for s in sheets}) == len(BRIDGE), "Missing or repeated sheet")
    return sorted(sheets, key=lambda s: (s["kickoff"], s["id"]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="Local directory with <Figshare file id>.xml files")
    parser.add_argument("--check", action="store_true", help="Compare with the saved version")
    args = parser.parse_args()
    rows = extract(args.folder)
    payload = "[\n" + ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows) + "\n]\n"
    if args.check:
        require(TARGET.read_text(encoding="utf-8") == payload, "Saved excerpt differs")
    else:
        TARGET.write_text(payload, encoding="utf-8")
    print(f"Verified {len(rows)} DFL match sheets")
