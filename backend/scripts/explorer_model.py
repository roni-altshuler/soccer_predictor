"""Day-blocked cross-competition forecasts for the season explorer.

Fit only on played matches. Never backfill a forecast for a past result.
The target is the score at the final whistle including extra time, excluding
shootouts. The record is separate from the season simulator and matchday.
"""
from collections import defaultdict
from datetime import date
from itertools import groupby
import math
import re

import numpy as np
from sklearn.linear_model import LogisticRegression

MODEL = "explorer-1"
INTERNATIONAL = {"afc.asian", "fifa.world", "fifa.world.w", "uefa.euro", "uefa.euro.w",
                 "concacaf.gold", "conmebol.america", "caf.nations", "uefa.nations"}


def category(cid):
    if cid in INTERNATIONAL:
        return "international"
    return "league" if re.match(r"^[a-z]{3}\.\d", cid) else "clubCup"


def unresolved(team):
    return bool(re.search(r"\b(TBD|winner|loser|runner.up|place|qualifier)\b", team, re.I))


def features(games):
    # Global ratings allow a club's league results to inform a cup match.
    # Separate national teams and women's teams even when names coincide.
    ratings = defaultdict(lambda: [1500., 0., 0., None])
    for day, batch in groupby(sorted(games, key=lambda m: m["date"][:10]), lambda m: m["date"][:10]):
        today = date.fromisoformat(day)
        updates = []
        for game in batch:
            cid = game["cid"]
            kind = category(cid)
            neutral = kind == "international" or game["phase"] == "final"
            sides = []
            for team in (game["home"], game["away"]):
                key = (cid.endswith(".w"), kind == "international", team)
                rating, form, played, last = ratings[key]
                # Regress inactive teams back towards the mean.
                days = (today - last).days if last else 0
                factor = 0.5 ** (days / 730)
                sides.append((key, 1500 + (rating - 1500) * factor, form * factor, played * factor))
            h, a = sides
            gap = (h[1] - a[1]) / 400
            form_gap = h[2] - a[2]
            x = [gap, form_gap, abs(gap), float(neutral), float(cid.endswith(".w")),
                 float(kind == "clubCup"), float(kind == "international"), gap * neutral]
            if game["score"] is None:
                if min(h[3], a[3]) >= 4 and not any(unresolved(t) for t in [game["home"], game["away"]]):
                    yield game, x, None
                continue
            diff = game["score"][0] - game["score"][1]
            y = 0 if diff > 0 else 1 if diff == 0 else 2
            yield game, x, y
            expected = 1 / (1 + 10 ** (-gap - (0 if neutral else .13)))
            change = 24 * (1 - y / 2 - expected) * math.log2(2 + abs(diff))
            for (key, rating, form, played), sign in [(h, 1), (a, -1)]:
                updates.append((key, [rating + sign * change,
                                      .8 * form + .2 * sign * max(-3, min(diff, 3)), played + 1, today]))
        for key, state in updates:
            ratings[key] = state


def evaluate(pred, actual):
    rows = np.eye(3)[actual]
    return {"n": len(actual), "brier": round(float(np.square(pred - rows).sum(axis=1).mean()), 5),
            "logLoss": round(float(-np.log(pred[np.arange(len(actual)), actual]).mean()), 5),
            "accuracy": round(float((pred.argmax(axis=1) == actual).mean()), 5)}


def forecast(games, as_of):
    train, upcoming = [], []
    eligible = (g for g in games if g["score"] is None or g["date"][:10] < as_of[:10])
    for g, x, y in features(eligible):
        if y is None:
            if g["date"] > as_of:
                upcoming.append((g, x))
        else:
            train.append((g, x, y))
    if not train:
        raise ValueError("No history for forecasting")
    cut = int(as_of[:4])
    # Compare against each competition's prior result frequencies on the
    # same fixtures. Each calendar year is held out as a whole.
    evidence = defaultdict(list)
    for year in range(cut - 3, cut + 1):
        past = [r for r in train if int(r[0]["date"][:4]) < year]
        test = [r for r in train if int(r[0]["date"][:4]) == year]
        if not test or len(past) < 500:
            continue
        model = LogisticRegression(max_iter=300).fit([x for _, x, _ in past], [y for _, _, y in past])
        base = defaultdict(lambda: np.ones(3))
        for g, _, y in past:
            base[g["cid"]][y] += 1
        for (g, _, y), p in zip(test, model.predict_proba([x for _, x, _ in test])):
            counts = base[g["cid"]]
            evidence[category(g["cid"])].append((y, p, counts / counts.sum()))
    report = {}
    for kind, results in evidence.items():
        y, predictions, prior = map(np.array, zip(*results))
        report[kind] = {"model": evaluate(predictions, y), "prior": evaluate(prior, y)}
    model = LogisticRegression(max_iter=300).fit([x for _, x, _ in train], [y for _, _, y in train])
    if upcoming:
        for (g, _), p in zip(upcoming, model.predict_proba([x for _, x in upcoming])):
            group = report.get(category(g["cid"]))
            if group and group["model"]["n"] >= 200 and all(
                group["model"][m] < group["prior"][m] for m in ("brier", "logLoss")
            ):
                g["forecast"] = {"model": MODEL, "asOf": as_of, "p": [round(float(v), 5) for v in p]}
    return {"version": MODEL, "from": cut - 3, "through": train[-1][0]["date"][:10], "groups": report}
