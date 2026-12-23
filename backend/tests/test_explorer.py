import gzip
import json
import unittest

from backend.scripts.build_explorer import DATA, fixture, resolve_goals
from backend.scripts.explorer_model import features, unresolved

ROOT = DATA / "explorer"


class ExplorerTests(unittest.TestCase):
    def test_same_day_is_blind_to_results(self):
        game = dict(cid="eng.1", home="Blue", away="Red", phase="", date="2025-10-19", score=[2, 0])
        rows = list(features([game, dict(game, score=[0, 1]), dict(game, date="2025-10-20")]))
        self.assertEqual(rows[0][1], rows[1][1])
        self.assertNotEqual(rows[0][1], rows[2][1])
        self.assertTrue(unresolved("TBD Away"))
        self.assertTrue(unresolved("Winner Group B"))

    def test_exclude_postponements_and_incomplete_timelines(self):
        event = {"date": "2027-01-02T12:00Z", "competitions": [{"status": {
            "type": {"name": "STATUS_POSTPONED", "state": "pre"}}}]}
        self.assertIsNone(fixture("eng.1", event, "2026-10-01"))
        self.assertEqual(resolve_goals([1, 1], [["35", 1, "Player", ""]]), [])

    def test_archive(self):
        manifest = json.loads((ROOT / "index.json").read_bytes())
        finals = 0
        for c in manifest["competitions"]:
            seasons = json.loads(gzip.decompress((ROOT / (c["id"] + ".json.gz")).read_bytes()))
            self.assertEqual(c["years"], sorted(map(int, seasons), reverse=True))
            seen = set()
            for games in seasons.values():
                self.assertTrue(games)
                self.assertEqual(games, sorted(games, key=lambda g: (g["date"], g["id"])))
                for game in games:
                    self.assertNotIn(game["id"], seen)
                    seen.add(game["id"])
                    if game["score"] is not None:
                        finals += 1
                        self.assertLessEqual(game["date"][:10], manifest["asOf"][:10])
                    elif not game.get("pending"):
                        self.assertGreater(game["date"], manifest["asOf"])
                    if "goals" in game:
                        self.assertTrue(resolve_goals(game["score"], game["goals"]))
                    if "forecast" in game:
                        forecast = game["forecast"]
                        self.assertLess(forecast["asOf"], game["date"])
                        self.assertTrue(all(0 <= v <= 1 for v in forecast["p"]))
                        self.assertAlmostEqual(sum(forecast["p"]), 1, places=4)
                        self.assertFalse(unresolved(game["home"]) or unresolved(game["away"]))
        self.assertEqual(finals, manifest["results"])

    def test_overlap_and_shootout(self):
        def games(cid, season):
            return json.loads(gzip.decompress((ROOT / (cid + ".json.gz")).read_bytes()))[season]
        league = games("eng.1", "2024")
        self.assertEqual(len(league), 380)
        self.assertEqual(len({g[t] for g in league for t in ("home", "away")}), 20)
        final = games("fifa.world", "2022")[-1]
        self.assertEqual(final["score"], [3, 3])
        self.assertEqual(final["pens"], [4, 2])
        self.assertEqual(len(final["goals"]), 6)
