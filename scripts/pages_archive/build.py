"""Produce a dedicated static archive from five exact local Git inputs. No network."""
import argparse
from datetime import datetime
from decimal import Decimal
import hashlib
from html import escape as h
import json
from pathlib import Path

COMMIT = "92c52880420ae14772c0df53d9fd37cd30573c73"
BASE = "/soccer_predictor/"
DATA = "src/data/dfl-match-sheets.v1.json"
BRAND = "public/brand/pitchverse-emblem.png"
HASHES = {
    DATA: "d62deb6bc9a74b71ae0962a40432c372a8c3cf0924fabfec8263fd3b45fd59e3",
    BRAND: "cc000875b555bc34e7bcf89118a2784db8a1f698a411954905cbcaf68effb8e3",
    "docs/DFL_MATCH_SHEETS.md": "515b4fc0d41027ef88666b21a78d17a9c00f81e3e9e2406bb8d36ec75270ba56",
    "src/data/dfl-match-sheets.v1.LICENSE.md": "bede3d8d2d00c5d3dc39a957622f671b0a42da942f6a6b35cbf5a6eaa8785b94",
    "LICENSE": "8061b6988df76dd6e8460352cb18689baac24c09c7c853de905182c76a9ed36f",
}
LEAGUES = {"DFL-COM-000001": "Bundesliga", "DFL-COM-000002": "2. Bundesliga"}
IDS = {"J03WMX","J03WN1","J03WOH","J03WOY","J03WPY","J03WQQ","J03WR9"}
PAPER = "https://doi.org/10.1038/s41597-025-04505-y"
DEPOSIT = "https://doi.org/10.6084/m9.figshare.28196177.v1"
CC = "https://creativecommons.org/licenses/by/4.0/"
NOTICE = "Historical archive only. Live scores, upcoming fixtures, forecasts, accuracy tracking, full search and accounts are unavailable here."


def load(root):
    sources = {}
    for name, expected in HASHES.items():
        p = root / name
        if p.is_symlink() or not p.resolve().is_relative_to(root.resolve()):
            raise ValueError("Untrusted path " + name)
        data = p.read_bytes()
        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError("Unreviewed input " + name)
        sources[name] = data
    games = json.loads(sources[DATA], parse_float=Decimal)
    if (len(games) != 7 or {code(m) for m in games} != IDS or
        [code(m) for m in games if "events" in m] != ["J03WMX"] or
        any(m["seasonId"] != "DFL-SEA-0001K6" or m["year"] != 2022
            or m["competitionId"] not in LEAGUES or m["recorded"] <= m["kickoff"] for m in games)):
        raise ValueError("Mixed or incomplete edition")
    return sources, games


def code(m):
    return m["id"].removeprefix("DFL-MAT-")


def url(m):
    return code(m).lower() + ".html"


def league(m):
    return LEAGUES[m["competitionId"]]


def date(m):
    k = datetime.fromisoformat(m["kickoff"])
    return f'{k.day} {("Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec")[k.month-1]} {k.year}'


def shell(title, body, current="", error=False):
    # GitHub may serve 404.html at any nesting depth.
    base = BASE if error else "./"
    home = base if error else "./"
    nav = "".join(f'<a href="{home if link=="index" else base+link+".html"}"'
                  + (' aria-current="page"' if current==link else '') + f'>{label}</a>'
                  for link,label in [("index","Matches"),("sources","Sources")])
    return f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex, nofollow">
<meta http-equiv="x-dns-prefetch-control" content="off">
<title>{h(title)} · Pitchverse archive</title>
<link rel="icon" href="{base}emblem.png">
<link rel="stylesheet" href="{base}archive.css">
</head><body>
<a class="skip" href="#main">Skip to content</a>
<header><div class="wrap top"><a class="brand" href="{home}"><img alt="" src="{base}emblem.png" width="38" height="38">Pitchverse</a>
<nav aria-label="Main">{nav}</nav></div></header>
<main class="wrap" id="main" tabindex="-1">{body}</main>
<footer><div class="wrap foot">
<p>{NOTICE}</p>
<p>Historical data adapted from <strong>Deutsche Fußball Liga (DFL)</strong> · Bassek, Rein, Weber &amp; Memmert (2025) · <a href="{CC}">CC BY 4.0</a>. <a href="{base}sources.html#credit">Attribution and changes</a></p>
</div></footer></body></html>
"""


def pitch(m):
    marks = []
    for e in m["events"]["rows"]:
        if "position" not in e:
            continue
        x,y = e["position"]
        home = e["club"] == m["clubs"][0]["id"]
        shape = '<circle r="1.06" class="home"/>' if home else '<path d="M0 -1.43 1.43 0 0 1.43 -1.43 0Z" class="away"/>'
        ring = '<circle r="1.86" class="ring"/>' if "score" in e else ""
        marks.append(f'<g class="mark" transform="translate({x} {y})">{ring}{shape}</g>')
    return f"""<svg class="pitch" viewBox="-1 -3 70 39" role="img" aria-label="Köln and Bayern shots towards the same goal. Circles for Köln, diamonds for Bayern, rings for goals.">
<path class="lines" d="M0 35V0H68V35M13.84 0V16.5H54.16V0M24.84 0V5.5H43.16V0M30.34 0V-1.8H37.66V0M26.69 16.5A9.15 9.15 0 0 0 41.31 16.5"/>
<circle class="spot" cx="34" cy="11" r=".28"/>{''.join(marks)}</svg>"""


def scoreboard(m):
    return ''.join(f'<span class="side"><span>{h(c["name"])}</span> <b>{n}</b></span>'
                   for c,n in zip(m["clubs"],m["result"]))


def index(games):
    featured = next(m for m in games if code(m)=="J03WMX")
    groups = ""
    for i,(comp,label) in enumerate(LEAGUES.items()):
        fixtures = sorted([m for m in games if m["competitionId"]==comp], key=lambda m:m["kickoff"][:10], reverse=True)
        rows = ""
        for m in fixtures:
            xtra = "Lineups + shots" if "events" in m else "Lineups"
            rows += f"""<li><a class="row" href="{url(m)}"><span class="date">{date(m)}<small>Matchday {m["matchday"]}</small></span>
<span class="pair">{scoreboard(m)}</span><span class="what">{xtra}</span><span class="arrow" aria-hidden="true">→</span></a></li>"""
        groups += f'<section id="division-{i+1}"><h2>{label} <small>{len(fixtures)} matches</small></h2><ul class="fixtures">{rows}</ul></section>'
    return shell("German football · 2022/23", f"""
<div class="kicker">Germany &nbsp; / &nbsp; 2022/23</div>
<h1>Match archive</h1>
<p class="lead">Seven completed matches from two German divisions. Compare starting lineups, coaches and match venues.</p>
<p class="notice"><b>Archive only</b> &nbsp; Live scores and forecasts are unavailable.</p>
<article class="hero feature"><div>
<div class="kicker">Bundesliga &nbsp; / &nbsp; 27 May 2023</div>
<h2 class="headline">Musiala wins it in the 89th minute</h2>
<p>1. FC Köln &nbsp; <strong>1–2</strong> &nbsp; FC Bayern München</p>
<a class="cta" href="{url(featured)}">Open match sheet <span aria-hidden="true">→</span></a></div>
<div class="preview">{pitch(featured)}<p>● Köln &nbsp; ◆ Bayern &nbsp; ◎ Goal &nbsp; · &nbsp; 21 shots</p></div></article>
<nav class="jump" aria-label="Jump to division"><a href="#division-1">Bundesliga</a><a href="#division-2">2. Bundesliga</a></nav>
{groups}
<p class="quiet">These seven match sheets cover 207 players. Five matches feature Fortuna Düsseldorf. The sample covers only part of the season.</p>""","index")


def lineup(club):
    def names(start):
        items = ""
        for p in club["players"]:
            if p["start"] != start:
                continue
            captain = ' <span class="captain">Captain</span>' if p["captain"] else ""
            items += f'<li><span class="num">{p["number"]}</span><span>{h(p["name"])}{captain}</span></li>'
        return f'<ul class="players">{items}</ul>'
    return f"""<article class="club"><h3>{h(club["name"])}</h3>
<p><strong>{h(club["formation"])}</strong> · Coach {h(club["coach"]["name"])}</p>
<h4>Starting XI</h4>{names(True)}
<details><summary>Bench · {sum(not p["start"] for p in club["players"])}</summary>{names(False)}</details></article>"""


def events(m):
    rows = m["events"]["rows"]
    names = {p["id"]:h(p["name"]) for c in m["clubs"] for p in c["players"]}
    goals = "".join(f'<li><b>{e["minute"]}′</b><span>{names[e["player"]]}{" (penalty)" if e["penalty"] else ""}</span><strong>{e["score"][0]}–{e["score"][1]}</strong></li>'
                    for e in rows if "score" in e)
    sub,shots,stats = "", "", ""
    sides = {m["clubs"][0]["id"]:"Köln",m["clubs"][1]["id"]:"Bayern"}
    for i,(cid,label) in enumerate(sides.items()):
        observed = [e for e in rows if e["club"]==cid and "position" in e]
        xg = sum(e["xg"] for e in observed)
        nonpen = sum(e["xg"] for e in observed if not e["penalty"])
        halves = [sum(e["xg"] for e in observed if e["half"]==k) for k in [1,2]]
        stats += f"""<div><strong>{"●" if i==0 else "◆"} {label}</strong><b>{xg:.2f} xG</b>
        <span>{len(observed)} shots</span><span>1st half {halves[0]:.2f} xG</span><span>2nd half {halves[1]:.2f} xG</span><span>Excl. penalties {nonpen:.2f} xG</span></div>"""
    for e in rows:
        text = f'<b>{e["minute"]}′</b><span><small>{sides[e["club"]]}</small>{names[e["player"]]}'
        if "off" in e:
            sub += f'<li>{text} on, {names[e["off"]]} off</span></li>'
        else:
            x,y=e["position"]
            shots += f'<li>{text} · {h(e["outcome"])}{" (penalty)" if e["penalty"] else ""}<small>{x:.1f} m across · {y:.1f} m from goal line</small></span><strong>{e["xg"]:.4f} xG</strong></li>'
    return f"""<section id="goals"><h2>Goals</h2><ol class="timeline">{goals}</ol></section>
<section id="shots"><h2>Shot map</h2>
<div class="analysis"><div class="field">{pitch(m)}<p>● Köln &nbsp; ◆ Bayern &nbsp; ◎ Goal</p></div><div class="stats">{stats}</div></div>
<p class="quiet">Both teams attack the goal at the top. Positions are approximate. The list measures across from the left and out from the goal line.</p>
<p>Expected goals (xG) is the sum of DFL’s estimates for these shots. Köln’s penalty contributed 0.7670 xG. These post-match statistics describe shot quality.</p>
<p class="quiet">DFL recorded 21 shots. A separate archive differs on Bayern’s count. Only DFL events appear here.</p>
<details><summary>All 21 shots in order</summary><ol class="timeline">{shots}</ol></details>
<details><summary>10 substitutions</summary><ol class="timeline">{sub}</ol></details></section>"""


def match(m):
    a,b = [c["name"] for c in m["clubs"]]
    when = datetime.fromisoformat(m["kickoff"])
    extra = '<a href="#goals">Goals</a><a href="#shots">Shot map</a>' if "events" in m else ""
    notes = (f' Event file {m["events"]["file"]} recorded {m["events"]["recorded"][:10]}.'
             if "events" in m else "")
    return shell(f"{a} vs {b}",f"""
<a class="back" href="./#division-{1 if m['competitionId']=='DFL-COM-000001' else 2}">← All matches</a>
<section class="hero result">
<div class="kicker">{league(m)} &nbsp; / &nbsp; 2022/23 &nbsp; / &nbsp; Matchday {m['matchday']}</div>
<h1 class="score">{scoreboard(m)}</h1>
<p><strong>Full time</strong> · {date(m)} · {when:%H:%M} UTC</p><p>{h(m['venue'])}</p></section>
<nav class="jump" aria-label="Match sections">{extra}<a href="#lineups">Lineups</a><a href="#record">Source</a></nav>
{events(m) if extra else '<p class="notice">This match has a team sheet only. Shots, expected goals and substitutions are unavailable.</p>'}
<section id="lineups"><h2>Lineups</h2><p class="quiet">Selections for this game only. Being on the bench does not confirm an appearance.</p>
<div class="squads">{''.join(lineup(c) for c in m['clubs'])}</div></section>
<section id="record"><h2>Source record</h2><p>DFL match {code(m)} · Match sheet {m['file']} recorded {m['recorded'][:10]}.{notes}</p>
<p class="quiet">These records were created after the match. They cannot establish when the lineups first became public.</p></section>
<a class="back" href="./">← Match archive</a>""")


def sources():
    return shell("Sources and coverage", f"""
<a class="back" href="./">← Match archive</a>
<article class="reading">
<h1>Sources and coverage</h1>
<p class="lead">Seven match sheets from the 2022/23 Bundesliga and 2. Bundesliga. Only 1. FC Köln vs FC Bayern München includes a shot and substitution log.</p>
<h2 id="credit">Data attribution</h2>
<p><strong>Deutsche Fußball Liga (DFL).</strong> Manuel Bassek, Robert Rein, Hendrik Weber and Daniel Memmert (2025), <a href="{PAPER}">An integrated dataset of spatiotemporal and event data in elite soccer</a>, Scientific Data 12, 195. <a href="{DEPOSIT}">Figshare dataset, version 1</a>.</p>
<p>The data excerpt is shared under <a href="{CC}">Creative Commons Attribution 4.0 International</a>. Please retain credit, license information and notice of changes. No endorsement, trademark, video or image rights are implied.</p>
<h2>Changes and limits</h2>
<p>Pitchverse filtered and normalized seven match sheets, shortened selected names and formation labels, and retained shots, DFL expected goals and substitutions from one event file. Shot positions are relative to the attacking team. Minutes are derived from half kickoffs. This edition groups the games by division, rounds aggregate xG after summing, and omits external match keys and player identifiers.</p>
<p>The source messages postdate the games. Team sheets show match selections only. The sample cannot establish complete rosters, player tracking or the accuracy of a forecast.</p>
<h2>Static edition</h2>
<p>{NOTICE} The archive uses local files without scripts, cookies or analytics. The hosting service may keep access logs.</p>
<p>Based on the <a href="https://github.com/roni-altshuler/soccer_predictor/tree/{COMMIT}">approved Pitchverse source revision</a> · <a href="license.txt">MIT software license</a>.</p></article>""","sources")


def build(root, dest):
    raw,games = load(root)
    pages = {"index.html":index(games), "sources.html":sources(),
        "404.html":shell("Page unavailable",f'<h1>Page unavailable</h1><p>Only the seven archived matches and source notes are available here. Live and forecast routes are offline.</p><a class="back" href="{BASE}">Go to the match archive →</a>',error=True)}
    pages.update({url(m):match(m) for m in games})
    files = {name:content.encode() for name,content in pages.items()}
    files.update({"archive.css":Path(__file__).with_name("archive.css").read_bytes(),
                  "license.txt":raw["LICENSE"],"emblem.png":raw[BRAND],".nojekyll":b""})
    dest.mkdir(parents=True,exist_ok=False)
    for name,data in files.items():
        (dest/name).write_bytes(data)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root",type=Path)
    parser.add_argument("destination",type=Path)
    args = parser.parse_args()
    build(args.root,args.destination)
