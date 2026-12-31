"""Gate the Season Forecast workflow on verified current-run schedules.

Explicit --output writes a diagnostic only, for offline inspection and UI tests.
Only --started-at can update the public schedule status.
"""
from __future__ import annotations

import argparse
from contextlib import closing
from datetime import datetime, timedelta, timezone
from itertools import permutations
import json
import os
import re
from pathlib import Path
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[2]


def valid_report(report: object, outcome: str) -> bool:
    if not isinstance(report, dict) or not isinstance(report.get("leagues"), list):
        return False
    expected = "checked" if outcome == "success" else "degraded"
    try:
        stamp = datetime.fromisoformat(report["attempted_at"])
        rows = report["leagues"]
        ids = [r["competition_id"] for r in rows]
        scope = {"eng.1", "esp.1", "ger.1", "ita.1", "fra.1", "usa.1"}
        if (stamp.tzinfo is None or report.get("state") != expected
                or type(report.get("schema_version")) is not int or report["schema_version"] != 1
                or type(report.get("request_limit")) is not int or report["request_limit"] != 6
                or not (expected == "degraded" and report.get("requests") is None
                        or type(report.get("requests")) is int and 0 <= report["requests"] <= 6)
                or len(ids) != len(set(ids)) or set(ids) - scope):
            return False
        for row in rows:
            if not isinstance(row["season"], str):
                return False
            if row["last_verified_at"] is not None:
                previous = datetime.fromisoformat(row["last_verified_at"])
                if previous.tzinfo is None or previous > stamp:
                    return False
        return expected != "checked" or (report["requests"] == 6 and set(ids) == scope
            and all(r["last_verified_at"] == report["attempted_at"] for r in rows))
    except (KeyError, TypeError, ValueError):
        return False


def write_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as file:
        tmp = Path(file.name)
        try:
            json.dump(payload, file, indent=2)
            file.write("\n")
            file.flush()
            os.fsync(file.fileno())
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise
    try:
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def record(report_path: Path, outcome: str, output: Path) -> dict:
    try:
        report = json.loads(report_path.read_text())
        if not valid_report(report, outcome):
            raise ValueError("inconsistent report")
    except (OSError, ValueError):
        report = {"schema_version": 1, "state": "degraded",
                  "attempted_at": datetime.now(timezone.utc).isoformat(),
                  "requests": None, "request_limit": 6, "leagues": [],
                  "reason": "check_report_unavailable"}
        try:
            previous = json.loads(output.read_text())
            if valid_report(previous, "success" if previous.get("state") == "checked" else "failure"):
                report["leagues"] = previous["leagues"]
        except (OSError, ValueError, AttributeError):
            pass
    report["workflow_run"] = os.environ.get("GITHUB_RUN_ID")
    write_json(output, report)
    return report


def publication_block(report, outcome, started_at, now, database):
    """Return a fixed diagnostic code. Never echo raw provider text to Actions."""
    if outcome != "success":
        if valid_report(report, "failure"):
            reason = report.get("reason")
            if isinstance(reason, str) and re.fullmatch(r"http_[1-5][0-9]{2}", reason):
                return reason
        return "schedule_check_failed"
    if not valid_report(report, "success") or report.get("reason") is not None:
        return "unverified_schedule"
    # Only the original routine report can pass, never a prior published status.
    if set(report) != {"schema_version", "state", "attempted_at", "requests",
                       "request_limit", "leagues", "reason"}:
        return "unexpected_report_fields"
    try:
        start = datetime.fromisoformat(started_at)
        checked = datetime.fromisoformat(report["attempted_at"])
        if checked.astimezone(timezone.utc).isoformat() != report["attempted_at"]:
            return "invalid_schedule_clock"
        if not now - timedelta(minutes=12) <= start <= checked <= now:
            return "outside_schedule_step"
    except (TypeError, ValueError):
        return "invalid_schedule_clock"

    from backend.services.fbref.routine_schedule import SCOPE
    from backend.services.forecast.completed_season import FORMATS
    from backend.services.prediction.historical_data import current_season

    # Use the same season logic and exact DB consumed by forecast_season.
    # YYYY alone cannot disambiguate the MLS transition in 2027.
    mls = current_season("mls", now)
    if mls not in FORMATS:
        return "unsupported_mls_format"
    year = current_season("premier_league", now)
    with closing(sqlite3.connect(database.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        for row in report["leagues"]:
            if set(row) != {"competition_id", "season", "last_verified_at"}:
                return "unexpected_league_fields"
            comp = row["competition_id"]
            season = str(mls) if comp == "usa.1" else f"{year}-{year + 1}"
            if row["season"] != season:
                return "wrong_season"
            league = SCOPE[comp]
            meta = db.execute(
                "SELECT scraped_at, fixtures, error FROM fbref_seasons WHERE league=? AND season=?",
                (league, season),
            ).fetchone()
            pairs = db.execute(
                "SELECT home, away FROM fbref_fixtures WHERE league=? AND season=?",
                (league, season),
            ).fetchall()
            if not pairs or meta != (report["attempted_at"], len(pairs), None):
                return "unverified_database"
            # Keeping every previously known pairing can still carry a hole
            # forward. Only the five European tables are double round robins.
            if comp != "usa.1":
                clubs = {club for pair in pairs for club in pair}
                if (not all(clubs) or len(pairs) != len(clubs) * (len(clubs) - 1)
                        or set(pairs) != set(permutations(clubs, 2))):
                    return "incomplete_schedule"
            # load_upcoming reads future rows across seasons before truncating labels.
            if db.execute(
                "SELECT 1 FROM fbref_fixtures WHERE league=? AND season<>? "
                "AND home_goals IS NULL AND date>=? LIMIT 1",
                (league, season, now.date().isoformat()),
            ).fetchone():
                return "unchecked_future_season"
    return None


def require_current(path, outcome, started_at, data, now, *, verify_only=False):
    status = data / "predictions/season_refresh_status.json"
    run = os.environ.get("GITHUB_RUN_ID")
    try:
        report = json.loads(path.read_text())
        block = publication_block(report, outcome, started_at, now, data / "fbref.sqlite")
        if not block and verify_only:
            # Never repair a missing or replaced status just before an upload.
            saved = json.loads(status.read_text())
            if not valid_report(saved, "success") or saved != {**report, "workflow_run": run}:
                block = "status_changed"
    except (OSError, ValueError, sqlite3.Error):
        block = "report_or_database_unavailable"
    if not run:
        block = "missing_workflow_run"
    if block:
        summary = f"Season forecast blocked ({block}). No new forecast or source verification published."
        print("::error::" + summary)
    else:
        summary = "Six current schedules verified. This check does not certify result freshness."
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as file:
            file.write("### Schedule input diagnostic\n\n" + summary + "\n")
    if block:
        return 1
    if not verify_only:
        write_json(status, {**report, "workflow_run": run})
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--report", type=Path, required=True)
    ap.add_argument("--outcome", choices=["success", "failure"], required=True)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--started-at", help="UTC start of this run's bounded schedule step")
    mode.add_argument("--output", type=Path, help="separate diagnostic file only")
    ap.add_argument("--verify-only", action="store_true", help="recheck the pending status without writing")
    args = ap.parse_args()
    if args.verify_only and args.started_at is None:
        ap.error("--verify-only requires --started-at")
    data = ROOT / "backend/data"
    if args.started_at is not None:
        return require_current(args.report, args.outcome, args.started_at, data,
                               datetime.now(timezone.utc), verify_only=args.verify_only)
    if args.output.resolve().is_relative_to(data.resolve()):
        ap.error("diagnostics must be outside backend/data")
    report = record(args.report, args.outcome, args.output)
    summary = f"Schedule check: {report['state']}. Provider requests: {report['requests']} / 6."
    if report["state"] == "degraded":
        summary += " Last-good schedule retained; kickoff times and postponements may be outdated."
        print("::warning::" + summary)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as file:
            file.write(summary + "\n\nThis checks fixtures, not the latest verified results.\n")
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as file:
            file.write(f"state={report['state']}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
