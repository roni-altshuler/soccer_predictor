"""Tests for the stream producer."""

from datetime import datetime, timezone
from unittest.mock import AsyncMock, Mock

import pytest

from backend.pipeline.streams.envelope import EventEnvelope, EventType
from backend.pipeline.streams.producer import StreamProducer


def test_publish_calls_xadd_with_envelope(fake_redis):
    p = StreamProducer("redis://injected", maxlen=100, client=fake_redis)
    env = EventEnvelope(
        event_type=EventType.MATCH_SCORE_CHANGED,
        source="fotmob",
        source_ts=datetime(2026, 5, 24, 12, 0, tzinfo=timezone.utc),
        match_id="fb-12345",
        payload={"home_score": 1, "away_score": 0},
    )
    msg_id = p.publish("stream:test", env)
    assert msg_id is not None
    # Read back the message via XREAD
    entries = fake_redis.xread({"stream:test": "0"})
    assert len(entries) == 1
    stream, msgs = entries[0]
    assert stream == "stream:test"
    assert len(msgs) == 1
    fields = msgs[0][1]
    restored = EventEnvelope.from_redis(fields)
    assert restored.event_type == EventType.MATCH_SCORE_CHANGED
    assert restored.match_id == "fb-12345"
    assert restored.payload["home_score"] == 1


def _score_event(index: int) -> EventEnvelope:
    return EventEnvelope(
        event_type=EventType.MATCH_SCORE_CHANGED,
        source="fotmob",
        source_ts=datetime(2026, 5, 24, 12, 0, tzinfo=timezone.utc),
        match_id=f"fb-{index}",
    )


def test_publish_forwards_approximate_maxlen():
    client = Mock()
    client.xadd.return_value = "123-4"
    producer = StreamProducer("redis://injected", maxlen=37, client=client)
    event = _score_event(0)

    assert producer.publish("stream:sync", event) == "123-4"
    client.xadd.assert_called_once_with(
        "stream:sync", event.to_redis(), maxlen=37, approximate=True
    )


@pytest.mark.asyncio
async def test_apublish_forwards_approximate_maxlen():
    client = AsyncMock()
    client.xadd.return_value = "456-7"
    producer = StreamProducer("redis://injected", maxlen=53, async_client=client)
    event = _score_event(0)

    assert await producer.apublish("stream:async", event) == "456-7"
    client.xadd.assert_awaited_once_with(
        "stream:async", event.to_redis(), maxlen=53, approximate=True
    )


# Cross multiple default 100-entry stream nodes. MAXLEN ~ can retain an
# incomplete node, so check which entries survived instead of an overshoot cap.
_TARGET = 7
_WRITES = 3 * 100 + _TARGET


def _assert_retained_suffix(ids, entries):
    retained = [message_id for message_id, _ in entries]
    assert len(set(ids)) == _WRITES
    assert ids[0] not in retained
    assert retained[-_TARGET:] == ids[-_TARGET:]
    assert retained == ids[-len(retained):]
    for i, (_, fields) in enumerate(entries, start=len(ids) - len(retained)):
        assert EventEnvelope.from_redis(fields).match_id == f"fb-{i}"


def test_publish_trims_via_maxlen(fake_redis):
    producer = StreamProducer("redis://injected", maxlen=_TARGET, client=fake_redis)
    stream = "stream:trimmed"
    ids = [producer.publish(stream, _score_event(i)) for i in range(_WRITES)]
    _assert_retained_suffix(ids, fake_redis.xrange(stream))


@pytest.mark.asyncio
async def test_apublish_trims_via_maxlen(fake_async_redis):
    producer = StreamProducer("redis://injected", maxlen=_TARGET, async_client=fake_async_redis)
    stream = "stream:trimmed-async"
    ids = [await producer.apublish(stream, _score_event(i)) for i in range(_WRITES)]
    _assert_retained_suffix(ids, await fake_async_redis.xrange(stream))
