"""Offline coverage of the ESPN schedule contract and publication failure gate."""

import json
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import AsyncMock, Mock

import httpx
import pytest
import yaml

from backend.scripts import predict_upcoming as publisher
from backend.scripts.predict_upcoming import fetch_upcoming_matches


NOW = datetime(2026, 10, 3, 12, tzinfo=timezone.utc)


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch):
    monkeypatch.setattr(publisher, "_utc_now", lambda: NOW)


def event(event_id="123", date="2026-10-03T15:00Z", name="STATUS_SCHEDULED"):
    return {
        "id": event_id,
        "date": date,
        "competitions": [
            {
                "id": event_id,
                "date": date,
                "timeValid": True,
                "status": {"type": {"name": name, "state": "pre", "completed": False}},
                "competitors": [
                    {"homeAway": "home", "team": {"id": "1", "displayName": "Home"}},
                    {"homeAway": "away", "team": {"id": "2", "displayName": "Away"}},
                ],
            }
        ],
    }


async def fetch(*events):
    response = httpx.Response(200, json={"events": list(events)})
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(lambda _: response)
    ) as client:
        return await fetch_upcoming_matches(client, "eng.1")


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "name",
    [
        "",
        "STATUS_HALFTIME",
        "STATUS_POSTPONED",
        "STATUS_CANCELED",
        "STATUS_IN_PROGRESS",
        "STATUS_FULL_TIME",
        "STATUS_UNKNOWN",
    ],
)
async def test_only_scheduled_events_are_eligible(name):
    assert await fetch(event(name=name)) == []


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "date",
    [
        "2020-01-01T15:00Z",
        "2026-10-03T12:00Z",
        "2026-10-03T13:59+02:00",
        "2026-10-18T00:00:00Z",
    ],
)
async def test_only_future_kickoffs_in_the_requested_window_are_eligible(date):
    assert await fetch(event(date=date)) == []


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "date",
    [
        "2026-10-03",
        "2026-10-03T15:00:00",
        "2026-10-03T15:00+02:72",
        "2026-10-03T15:00-00:00",
        "2026-10-03T25:01Z",
        "2026-02-30T14:00Z",
        None,
    ],
)
async def test_malformed_clocks_fail_instead_of_guessed_kickoffs(date):
    with pytest.raises(RuntimeError, match="eng.1"):
        await fetch(event(date=date))


@pytest.mark.asyncio
async def test_schedule_evidence_must_agree(caplog):
    uncertain = event()
    comp = uncertain["competitions"][0]
    del comp["timeValid"]
    assert await fetch(uncertain) == []
    assert "No confirmed kickoff" in caplog.text
    for value in (False, 1, None):
        comp["timeValid"] = value
        assert await fetch(uncertain) == []
    comp["timeValid"] = True
    uncertain["status"] = {"type": {"name": "STATUS_IN_PROGRESS"}}
    assert await fetch(uncertain) == []
    del uncertain["status"]
    comp["status"]["type"]["completed"] = True
    assert await fetch(uncertain) == []
    comp["status"]["type"].update(completed=False, state="in")
    assert await fetch(uncertain) == []


@pytest.mark.asyncio
async def test_conflicts_fail_in_both_orders_and_invalid_sides_are_refused():
    for conflict in (event(date="2026-10-03T16:00Z"), event(name="STATUS_CANCELED")):
        for pair in ((event(), conflict), (conflict, event())):
            with pytest.raises(RuntimeError):
                await fetch(*pair)
    bad = event()
    bad["competitions"][0]["competitors"][1]["team"]["id"] = "1"
    with pytest.raises(RuntimeError):
        await fetch(bad)
    for field, value in (("id", "999"), ("date", "2026-10-03T16:00Z")):
        bad = event()
        bad["competitions"][0][field] = value
        with pytest.raises(RuntimeError):
            await fetch(bad)


@pytest.fixture
def isolated_publisher(monkeypatch, tmp_path):
    """Run the scheduled entry point with no real providers, models or archive."""
    fixtures = AsyncMock()
    monkeypatch.setattr(publisher, "DATA_DIR", tmp_path)
    monkeypatch.setattr(publisher, "LEAGUES", {"eng.1": "Premier League"})
    monkeypatch.setattr(publisher, "fetch_upcoming_matches", fixtures)
    monkeypatch.setattr(publisher, "fetch_league_results", AsyncMock(return_value=[]))
    monkeypatch.setattr(publisher, "_get_registry", lambda: None)
    monkeypatch.setattr(publisher, "_predict_dixon_coles", lambda *args: None)
    monkeypatch.setattr(publisher, "_predict_unified", lambda *args: None)
    return fixtures


@pytest.mark.asyncio
async def test_save_aware_first_pick_and_preserve_it_across_reschedules(
    isolated_publisher, tmp_path, monkeypatch
):
    month = tmp_path / "predictions_2026-10.json"
    original = {
        "match_id": "321",
        "model_used": "legacy",
        "actual_winner": None,
        "prediction_timestamp": "2026-08-13T10:00:00",
        "unknown": [7],
    }
    month.write_text(json.dumps({"month": "2026-10", "predictions": [original]}))
    monkeypatch.setattr(
        publisher, "_utc_now", lambda: datetime(2026, 10, 31, 12, tzinfo=timezone.utc)
    )
    isolated_publisher.return_value = await fetch(
        event("321", date="2026-10-31T14:00Z"),
        event("123", date="2026-11-01T00:10+02:00"),
    )
    await publisher.predict_upcoming()
    after = month.read_bytes()
    data = json.loads(after)
    assert data["count"] == 2
    prior, saved = data["predictions"]
    assert prior == original
    assert saved["match_id"] == "123"
    assert saved["match_date"] == "2026-10-31"
    assert saved["kickoff_at"] == "2026-10-31T22:10:00+00:00"
    assert saved["prediction_timestamp"] == "2026-10-31T12:00:00+00:00"
    assert saved["competition_id"] == "eng.1"
    assert (saved["home_team_id"], saved["away_team_id"]) == ("1", "2")
    assert saved["actual_winner"] is None
    blocked = Mock(side_effect=AssertionError("Attempted to replace an existing pick"))
    monkeypatch.setattr(publisher, "_predict_unified", blocked)
    isolated_publisher.return_value = await fetch(
        event("123", date="2026-11-02T15:00Z")
    )
    await publisher.predict_upcoming()
    assert month.read_bytes() == after
    assert list(tmp_path.glob("predictions_*.json")) == [month]
    blocked.assert_not_called()


@pytest.mark.asyncio
async def test_cross_league_identity_conflict_stops_all_writes(
    isolated_publisher, tmp_path, monkeypatch
):
    monkeypatch.setattr(publisher, "LEAGUES", {"eng.1": "England", "ita.1": "Italy"})
    isolated_publisher.side_effect = [await fetch(event()), await fetch(event())]
    with pytest.raises(ValueError, match="multiple competitions"):
        await publisher.predict_upcoming()
    assert not list(tmp_path.iterdir())


@pytest.mark.asyncio
async def test_kickoff_rechecked_after_inference(
    isolated_publisher, tmp_path, monkeypatch
):
    isolated_publisher.return_value = await fetch(event())
    # The fixture was in the future at intake and inference. At save it has started.
    times = iter([NOW, NOW, NOW.replace(hour=15)])
    monkeypatch.setattr(publisher, "_utc_now", lambda: next(times))
    await publisher.predict_upcoming()
    assert not list(tmp_path.iterdir())


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "broken",
    ["{", '{"count":1,"predictions":[]}', '{"predictions":[{"match_id":null}]}'],
)
async def test_unknown_prior_history_stops_before_fetch(
    isolated_publisher, tmp_path, broken
):
    old = tmp_path / "predictions_2026-09.json"
    old.write_text(broken)
    with pytest.raises(ValueError):
        await publisher.predict_upcoming()
    isolated_publisher.assert_not_called()
    assert old.read_text() == broken


def test_append_rechecks_existing_ids_and_never_truncates_on_failure(
    tmp_path, monkeypatch
):
    monkeypatch.setattr(publisher, "DATA_DIR", tmp_path)
    prior = tmp_path / "predictions_2026-10.json"
    prior.write_text('{"predictions":[{"match_id":123,"actual_winner":"away"}]}')
    before = prior.read_bytes()
    assert publisher._append_predictions({"2026-11": [{"match_id": "123"}]}) == {}
    assert not (tmp_path / "predictions_2026-11.json").exists()
    invalid = {
        "match_id": "999",
        "prediction_timestamp": NOW.isoformat(),
        "kickoff_at": "2026-10-03T15:00Z",
        "league": "test",
        "x": float("nan"),
    }
    with pytest.raises(ValueError):
        publisher._append_predictions({"2026-10": [invalid]})
    assert prior.read_bytes() == before
    assert list(tmp_path.iterdir()) == [prior]


@pytest.mark.asyncio
async def test_range_rejection_retries_each_day_and_deduplicates():
    dates = []

    def respond(request):
        date = request.url.params["dates"]
        dates.append(date)
        if "-" in date:
            return httpx.Response(400)
        return httpx.Response(200, json={"events": [event()]})

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        matches = await fetch_upcoming_matches(client, "eng.1", days_ahead=1)
    assert len(dates) == 3
    assert dates[1:] == dates[0].split("-")
    assert [m["id"] for m in matches] == ["123"]


@pytest.mark.asyncio
async def test_valid_empty_schedule_is_successful():
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(
            lambda request: httpx.Response(200, json={"events": []})
        )
    ) as client:
        assert await fetch_upcoming_matches(client, "eng.1") == []


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(503),
        httpx.Response(200, json={}),
        httpx.Response(200, json={"events": None}),
        httpx.Response(200, text="not json"),
        httpx.Response(200, json={"events": [{}]}),
    ],
)
async def test_failures_are_not_empty_schedules(response):
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(lambda request: response)
    ) as client:
        with pytest.raises(RuntimeError, match="eng.1"):
            await fetch_upcoming_matches(client, "eng.1")


@pytest.mark.asyncio
async def test_daily_failure_cannot_publish_a_partial_schedule():
    calls = 0

    def respond(request):
        nonlocal calls
        calls += 1
        if calls == 1:
            return httpx.Response(400)
        if calls == 2:
            return httpx.Response(200, json={"events": [event()]})
        return httpx.Response(503)

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        with pytest.raises(RuntimeError):
            await fetch_upcoming_matches(client, "eng.1", days_ahead=1)


def test_prediction_failure_blocks_feedback_and_publication():
    path = (
        Path(__file__).resolve().parents[2]
        / ".github/workflows/prediction_pipeline.yml"
    )
    steps = yaml.safe_load(path.read_text())["jobs"]["prediction-pipeline"]["steps"]
    generate = next(s for s in steps if s.get("name") == "Generate new predictions")
    assert not generate.get("continue-on-error", False)
    for name in ("Run training feedback", "Commit updated predictions"):
        step = next(s for s in steps if s.get("name") == name)
        assert step.get("if", "success()") == "success()"
