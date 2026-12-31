"""Offline current-season checks: denied/partial input must not replace good data."""
from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys

import httpx
import pytest
import yaml

from backend.scripts import ingest_fbref_schedules as ingest
from backend.scripts.record_schedule_refresh import record
from backend.services.fbref.routine_schedule import SCOPE, refresh

NOW = datetime(2026, 10, 10, 10, tzinfo=timezone.utc)
ROOT = Path(__file__).resolve().parents[2]


def database(path, now=NOW):
    with sqlite3.connect(path) as db:
        db.executescript(ingest.SCHEMA)
        for comp, league in SCOPE.items():
            start = now.year if comp == 'usa.1' or now.month >= 7 else now.year - 1
            season = str(start) if comp == 'usa.1' else f'{start}-{start + 1}'
            url = f'https://fbref.com/en/comps/9/{comp}/{season}/schedule/test'
            db.execute('INSERT INTO fbref_seasons VALUES (?,?,?,?,?,?,?)',
                       (league, season, url, url, 1, '2026-09-01T10:00:00+00:00', None))
            db.execute('INSERT INTO fbref_fixtures VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                       (league, season, 'old-key', None, f'{start}-10-12', '1', None,
                        '12:00', 'Home', 'Away', None, None, None, None, None, None, None))
        db.execute('INSERT INTO fbref_seasons VALUES (?,?,?,?,?,?,?)',
                   ('France Ligue 1', '2010-2011', 'historic', None, 0, 'old', None))


def page(*, day='2026-10-13', home='Home', duplicate=False, reverse=False):
    row = f'<tr><td data-stat="date">{day}</td><td data-stat="home_team">{home}</td><td data-stat="away_team">Away</td><td data-stat="score"></td></tr>'
    if reverse:
        row += '<tr><td data-stat="date">2026-10-20</td><td data-stat="home_team">Away</td><td data-stat="away_team">Home</td><td data-stat="score"></td></tr>'
    return f'<html><body class="fb"><table>{row * (2 if duplicate else 1)}</table>{" " * 21000}</body></html>'


def run(path, handler, now=NOW):
    calls, waits = [], []
    def wrapped(request):
        calls.append(str(request.url))
        return handler(request, len(calls))
    result = refresh(path, now=now, transport=httpx.MockTransport(wrapped), sleep=waits.append)
    return result, calls, waits


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def test_success_checks_six_pages_replaces_postponed_keys_and_preserves_history(tmp_path):
    path = tmp_path / 'fbref.sqlite'
    database(path)
    report, calls, waits = run(path, lambda *_: httpx.Response(200, text=page()))
    assert report['state'] == 'checked'
    assert len(calls) == report['requests'] == report['request_limit'] == 6
    assert len(waits) == 5 and all(5 < wait <= 6 for wait in waits)
    assert all('/history/' not in url for url in calls)
    with sqlite3.connect(path) as db:
        assert db.execute('SELECT COUNT(*) FROM fbref_fixtures').fetchone()[0] == 6
        assert db.execute('SELECT DISTINCT date FROM fbref_fixtures').fetchall() == [('2026-10-13',)]
        assert db.execute("SELECT scraped_at FROM fbref_seasons WHERE season='2010-2011'").fetchone()[0] == 'old'
        assert db.execute('SELECT COUNT(*) FROM fbref_seasons WHERE scraped_at=?', (NOW.isoformat(),)).fetchone()[0] == 6
    assert all(r['last_verified_at'] == NOW.isoformat() for r in report['leagues'])


def test_production_verification_is_stamped_after_requests_not_before(tmp_path, monkeypatch):
    path = tmp_path / 'fbref.sqlite'
    database(path)
    finished = NOW + timedelta(minutes=2)
    times = iter([NOW, finished])
    class Clock(datetime):
        @classmethod
        def now(cls, _tz=None): return next(times)
    monkeypatch.setattr('backend.services.fbref.routine_schedule.datetime', Clock)
    result = refresh(path, transport=httpx.MockTransport(lambda _: httpx.Response(200, text=page())), sleep=lambda _: None)
    assert result['state'] == 'checked' and result['attempted_at'] == finished.isoformat()
    assert all(r['last_verified_at'] == finished.isoformat() for r in result['leagues'])
    with sqlite3.connect(path) as db:
        assert db.execute('SELECT DISTINCT scraped_at FROM fbref_seasons WHERE fixtures=1').fetchall() == [(finished.isoformat(),)]


@pytest.mark.parametrize('status', [403, 429, 500, 302])
def test_denied_or_redirected_page_stops_without_retry_and_preserves_bytes(tmp_path, status):
    path = tmp_path / 'fbref.sqlite'
    database(path)
    before = digest(path)
    report, calls, waits = run(path, lambda _, n: httpx.Response(status if n == 2 else 200, text=page()))
    assert report['state'] == 'degraded' and report['reason'] == f'http_{status}'
    assert len(calls) == 2 and len(waits) == 1
    assert digest(path) == before
    assert all(r['last_verified_at'] == '2026-09-01T10:00:00+00:00' for r in report['leagues'])


@pytest.mark.parametrize('html', [page(home='Other'), page(duplicate=True), page(day='tomorrow'), page(day='2027-10-13'),
                                  '<table></table>', '<title>Just a moment...</title>' + ' ' * 21000])
def test_partial_invalid_or_challenged_schedule_never_reports_success(tmp_path, html):
    path = tmp_path / 'fbref.sqlite'
    database(path)
    before = digest(path)
    report, calls, _ = run(path, lambda *_: httpx.Response(200, text=html))
    assert report['state'] == 'degraded' and len(calls) == 1
    assert digest(path) == before


def test_transport_failure_and_missing_input_do_not_create_or_replace_database(tmp_path):
    path = tmp_path / 'fbref.sqlite'
    report, calls, _ = run(path, lambda *_: pytest.fail('no network for missing input'))
    assert report['state'] == 'degraded' and not path.exists() and calls == []
    database(path)
    before = digest(path)
    def unavailable(request, _):
        raise httpx.ReadTimeout('timed out', request=request)
    report, calls, _ = run(path, unavailable)
    assert report['reason'] == 'transport_unavailable' and len(calls) == 1
    assert digest(path) == before


@pytest.mark.parametrize('now', [datetime(2026, 1, 10, tzinfo=timezone.utc), NOW])
def test_current_scope_uses_calendar_mls_and_european_season_boundaries(tmp_path, now):
    path = tmp_path / 'fbref.sqlite'
    database(path, now)
    day = '2026-03-13' if now.month == 1 else '2026-10-13'
    report, calls, _ = run(path, lambda *_: httpx.Response(200, text=page(day=day)), now)
    assert report['state'] == 'checked' and len(calls) == 6
    european = '2025-2026' if now.month == 1 else '2026-2027'
    assert {r['season'] for r in report['leagues'] if r['competition_id'] != 'usa.1'} == {european}
    assert report['leagues'][-1]['season'] == '2026'


@pytest.mark.parametrize('change', ['missing', 'foreign_url'])
def test_scope_metadata_is_validated_before_any_request(tmp_path, change):
    path = tmp_path / 'fbref.sqlite'
    database(path)
    with sqlite3.connect(path) as db:
        if change == 'missing': db.execute("DELETE FROM fbref_seasons WHERE league='USA MLS'")
        else: db.execute("UPDATE fbref_seasons SET schedule_url='https://example.com/private' WHERE league='USA MLS'")
    before = digest(path)
    report, calls, _ = run(path, lambda *_: pytest.fail('invalid input must not fetch'))
    assert report['state'] == 'degraded' and calls == [] and digest(path) == before


def test_routine_cli_does_not_import_optional_scraper_or_browser(tmp_path, monkeypatch):
    path, report_path = tmp_path / 'fbref.sqlite', tmp_path / 'report.json'
    database(path)
    monkeypatch.setattr(ingest, 'DB', path)
    monkeypatch.setitem(sys.modules, 'ScraperFC', None)
    monkeypatch.setitem(sys.modules, 'botasaurus', None)
    monkeypatch.setattr('backend.services.fbref.routine_schedule.refresh',
                        lambda p: run(p, lambda *_: httpx.Response(403))[0])
    assert ingest.main(['--routine', '--report', str(report_path)]) == 1
    assert json.loads(report_path.read_text())['reason'] == 'http_403'


@pytest.mark.parametrize('extra', [[], ['--current-season'], ['--leagues', 'all'], ['--refresh']])
def test_routine_requires_report_and_refuses_scrape_modes(tmp_path, extra):
    args = ['--routine'] if not extra else ['--routine', '--report', str(tmp_path / 'r'), *extra]
    with pytest.raises(SystemExit) as exc: ingest.main(args)
    assert exc.value.code == 2


@pytest.mark.parametrize('content', [None, '{broken', '{}', '{"state":"checked","schema_version":1}'])
def test_failed_or_missing_diagnostic_is_degraded(tmp_path, content):
    path, output = tmp_path / 'report', tmp_path / 'status.json'
    if content is not None: path.write_text(content)
    output.write_text('{"state":"checked"}')
    result = record(path, 'failure', output)
    assert result['state'] == 'degraded' and result['requests'] is None
    assert json.loads(output.read_text()) == result


def test_report_publication_keeps_dates_and_missing_report_keeps_prior_verification(tmp_path):
    db, path, output = tmp_path / 'fbref.sqlite', tmp_path / 'report', tmp_path / 'status.json'
    database(db)
    checked, _, _ = run(db, lambda *_: httpx.Response(200, text=page()))
    path.write_text(json.dumps(checked))
    assert record(path, 'success', output)['leagues'] == checked['leagues']
    path.unlink()
    failed = record(path, 'failure', output)
    assert failed['state'] == 'degraded' and failed['leagues'] == checked['leagues']
    assert failed['requests'] is None
    assert record(path, 'failure', output)['leagues'] == checked['leagues']


def test_inconsistent_success_is_degraded_instead_of_certifying_zero_checks(tmp_path):
    db, path, output = tmp_path / 'fbref.sqlite', tmp_path / 'report', tmp_path / 'status.json'
    database(db)
    checked, _, _ = run(db, lambda *_: httpx.Response(200, text=page()))
    checked['requests'] = 0
    path.write_text(json.dumps(checked))
    assert record(path, 'success', output)['state'] == 'degraded'


def recorder_cli(tmp_path, report, outcome, *, fail_write=False):
    source = tmp_path / 'report.json'
    source.write_text(json.dumps(report))
    output = tmp_path / 'status.json'
    env = {**os.environ, 'GITHUB_RUN_ID': 'current-run',
           'GITHUB_OUTPUT': str(tmp_path / 'step-output'),
           'GITHUB_STEP_SUMMARY': str(tmp_path / 'step-summary')}
    command = [sys.executable, '-m', 'backend.scripts.record_schedule_refresh']
    if fail_write:
        # Run the real entry point with only the atomic replacement failing.
        wrapper = ("from unittest.mock import patch; import runpy\n"
                   "with patch('backend.scripts.record_schedule_refresh.os.replace', "
                   "side_effect=PermissionError('synthetic status write denied')):\n"
                   "    runpy.run_module('backend.scripts.record_schedule_refresh', run_name='__main__')")
        command = [sys.executable, '-c', wrapper]
    return subprocess.run([*command, '--report', str(source), '--outcome', outcome,
                           '--output', str(output)], cwd=ROOT, env=env,
                          capture_output=True, text=True)


@pytest.mark.parametrize('state', ['checked', 'degraded'])
def test_explicit_diagnostic_generation_is_independent_of_check_state(tmp_path, state):
    db = tmp_path / 'fbref.sqlite'
    database(db)
    report, _, _ = run(db, lambda *_: httpx.Response(200, text=page()))
    report.update(state=state, requests=6 if state == 'checked' else 1)
    result = recorder_cli(tmp_path, report, 'success' if state == 'checked' else 'failure')
    assert result.returncode == 0, result.stderr
    written = json.loads((tmp_path / 'status.json').read_text())
    assert written['state'] == state and written['workflow_run'] == 'current-run'
    assert (tmp_path / 'step-output').read_text() == f'state={state}\n'
    assert ('::warning::' in result.stdout) == (state == 'degraded')


def test_inconsistent_success_cli_records_degraded_diagnostic(tmp_path):
    result = recorder_cli(tmp_path, {}, 'success')
    assert result.returncode == 0, result.stderr
    assert json.loads((tmp_path / 'status.json').read_text())['state'] == 'degraded'
    assert (tmp_path / 'step-output').read_text() == 'state=degraded\n'


@pytest.mark.parametrize('state', ['checked', 'degraded'])
def test_recorder_write_failure_preserves_prior_checked_status_and_blocks_publication(tmp_path, state):
    db = tmp_path / 'fbref.sqlite'
    database(db)
    previous, _, _ = run(db, lambda *_: httpx.Response(200, text=page()))
    previous['workflow_run'] = 'previous-run'
    output = tmp_path / 'status.json'
    output.write_text(json.dumps(previous))
    forecast, snapshots = tmp_path / 'forecast.json', tmp_path / 'snapshots.csv'
    forecast.write_text('{"generated_at":"previous-run"}')
    snapshots.write_text('previous snapshot\n')
    for args in [['init', '-q'], ['add', output.name, forecast.name, snapshots.name],
                 ['-c', 'user.name=Offline probe', '-c', 'user.email=probe@example.invalid',
                  'commit', '-qm', 'synthetic prior publication']]:
        subprocess.run(['git', *args], cwd=tmp_path, capture_output=True, check=True)
    before = {p: p.read_bytes() for p in [output, forecast, snapshots]}
    report = {**previous, 'state': state, 'attempted_at': (NOW + timedelta(days=1)).isoformat()}
    if state == 'checked':
        report['leagues'] = [{**row, 'last_verified_at': report['attempted_at']} for row in report['leagues']]
    else:
        report['requests'] = 1
    result = recorder_cli(tmp_path, report, 'success' if state == 'checked' else 'failure', fail_write=True)
    assert result.returncode != 0 and 'synthetic status write denied' in result.stderr
    assert all(p.read_bytes() == data for p, data in before.items())
    assert not (tmp_path / 'step-output').exists()
    # Reproduce why staging a required filename alone was insufficient.
    staged = subprocess.run(['git', 'add', output.name], cwd=tmp_path, capture_output=True)
    assert staged.returncode == 0
    steps = yaml.safe_load((ROOT / '.github/workflows/season_forecast.yml').read_text())['jobs']['forecast']['steps']
    status = next(s for s in steps if s.get('id') == 'schedule_status')
    assert not status.get('continue-on-error') and 'if' not in status
    # These steps use GitHub's default success() prerequisite, so a failed
    # recorder cannot replace the last-good forecast or release history.
    for name in ['Generate season forecast', 'Record what this forecast said',
                 'Publish snapshot table', 'Commit refreshed forecast']:
        step = next(s for s in steps if s.get('name') == name)
        assert steps.index(status) < steps.index(step)
        assert 'if' not in step and not step.get('continue-on-error')


def test_workflow_requires_checked_inputs_before_all_forecast_writes():
    workflow = yaml.load((ROOT / '.github/workflows/season_forecast.yml').read_text(),
                         Loader=yaml.BaseLoader)
    assert set(workflow['on']) == {'schedule', 'workflow_dispatch'}
    assert workflow['jobs']['forecast']['if'] == "github.ref == 'refs/heads/main'"
    assert workflow['on']['schedule'] == [{'cron': '30 7 * * *'}]
    steps = workflow['jobs']['forecast']['steps']
    schedule = next(s for s in steps if s.get('id') == 'schedule')
    status = next(s for s in steps if s.get('id') == 'schedule_status')
    path = '"$RUNNER_TEMP/schedule-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT.json"'
    assert '--routine --report ' + path in schedule['run']
    assert '--current-season --stale-days' not in schedule['run']
    assert schedule['continue-on-error'] == 'true' and schedule['timeout-minutes'] == '12'
    assert schedule['run'].index('started_at=') < schedule['run'].index('ingest_fbref_schedules')
    assert steps.index(status) == steps.index(schedule) + 1
    assert 'backend.scripts.record_schedule_refresh' in status['run']
    assert '--report ' + path in status['run'] and '--output' not in status['run']
    assert "--started-at '${{ steps.schedule.outputs.started_at }}'" in status['run']
    assert "--outcome '${{ steps.schedule.outcome }}'" in status['run']
    # No catch-all final step, success override or upload before the gate.
    for step in steps[steps.index(status):]:
        assert 'if' not in step and 'continue-on-error' not in step
    for step in steps[:steps.index(status)]:
        assert not any(op in step.get('run', '') for op in (
            'gh release upload', 'git push', 'forecast_season', 'evaluate_live',
            'build_conferences', 'capture_projection_history'))
    names = [step['name'] for step in steps]
    ordered = [
        'Download forecast inputs', 'Restore the published prediction history',
        'Refresh current-season results', status['name'], 'Refresh MLS conference membership',
        'Rebuild canonical layer', 'Verify the corpus is the one the published metrics describe',
        'Generate season forecast', 'Record what this forecast said',
        'Score the live published forecasts', 'Recheck schedule status before either publication',
        'Stage the complete forecast before release uploads',
        'Publish snapshot table', 'Commit refreshed forecast',
    ]
    indexes = [names.index(name) for name in ordered]
    assert indexes == sorted(indexes)
    assert all('continue-on-error' not in steps[i] for i in indexes)
    recheck = steps[indexes[-4]]['run']
    assert recheck.replace(' --verify-only', '') == status['run']
    stage = steps[indexes[-3]]['run']
    assert '|| true' not in stage and 'test -s "$file"' in stage and 'git add -- "$@"' in stage
    assert {s for s in stage.split() if s.startswith('backend/data/')} == set(PUBLIC)
    publish = steps[indexes[-2]]['run']
    assert publish.index('--previous-input') < publish.index('gh release upload') < publish.index('--clobber')
    assert 'git push' in steps[indexes[-1]]['run']
    import ast
    tree = ast.parse((ROOT / 'backend/scripts/forecast_season.py').read_text())
    served = next(ast.literal_eval(node.value) for node in tree.body
                  if isinstance(node, ast.AnnAssign) and getattr(node.target, 'id', None) == 'LEAGUES')
    assert set(SCOPE) == set(served)


STATUS = 'backend/data/predictions/season_refresh_status.json'
PUBLIC = [STATUS, 'backend/data/predictions/season_fixtures.json',
          'backend/data/predictions/season_projections.json',
          'backend/data/predictions/projection_history.jsonl', 'backend/data/conferences.json',
          'backend/data/evaluation/live.json', 'backend/data/evaluation/track_record.json']


@pytest.fixture
def publication(tmp_path, monkeypatch):
    from backend.scripts import record_schedule_refresh as gate

    class Clock(datetime):
        @classmethod
        def now(cls, _tz=None):
            return NOW + timedelta(seconds=10)

    monkeypatch.setattr(gate, 'datetime', Clock)
    monkeypatch.setattr(gate, 'ROOT', tmp_path)
    monkeypatch.setenv('GITHUB_RUN_ID', '102')
    monkeypatch.setenv('GITHUB_STEP_SUMMARY', str(tmp_path / 'summary'))
    db = tmp_path / 'backend/data/fbref.sqlite'
    files = [tmp_path / name for name in PUBLIC + ['prediction_snapshots.csv.gz']]
    for path in files:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b'previous approved artifact\n')
    database(db)
    # Exercise the existing synthetic Home/Away fixture in both directions.
    checked, _, _ = run(db, lambda *_: httpx.Response(200, text=page(reverse=True)))
    assert checked['state'] == 'checked'
    previous = {**checked, 'workflow_run': '101'}
    files[0].write_text(json.dumps(previous))
    before = {p: digest(p) for p in files}

    def invoke(payload=checked, outcome='success', start=NOW - timedelta(minutes=1)):
        path = tmp_path / 'raw.json'
        if payload is not None:
            path.write_text(payload if isinstance(payload, str) else json.dumps(payload))
        monkeypatch.setattr(sys, 'argv', ['record', '--report', str(path), '--outcome', outcome,
                                         '--started-at', start.isoformat()])
        return gate.main()

    return checked, db, invoke, before


@pytest.mark.parametrize('case', [
    'failed', '403', 'missing', 'invalid', 'unknown', 'degraded', 'schema', 'zero_checks',
    'incomplete', 'duplicate', 'wrong_season', 'future', 'stale', 'pre_step', 'clock_naive',
    'old_verification', 'mixed_state', 'previous_run', 'no_run', 'database_missing',
    'database_stale', 'database_partial', 'database_error', 'foreign_season', 'unreviewed_mls',
    'missing_pair', 'invalid_timestamp',
])
def test_reject_does_not_replace_verified_status_or_any_forecast(publication, tmp_path, monkeypatch, case):
    report, db, invoke, before = publication
    kwargs = {}
    first = report['leagues'][0]
    if case == 'failed':
        kwargs['outcome'] = 'failure'
    elif case == '403':
        report.update(state='degraded', requests=1, reason='http_403')
        kwargs['outcome'] = 'failure'
    elif case == 'missing':
        kwargs['payload'] = None
    elif case == 'invalid':
        kwargs['payload'] = '{'
    elif case in ('unknown', 'degraded'):
        report.update(state=case)
    elif case == 'schema':
        report.update(schema_version=True)
    elif case == 'zero_checks':
        report['requests'] = 0
    elif case == 'incomplete':
        report['leagues'].pop()
    elif case == 'duplicate':
        report['leagues'][-1] = first
    elif case == 'wrong_season':
        first['season'] = '2025-2026'
    elif case in ('future', 'stale', 'pre_step'):
        seconds = {'future': 11, 'stale': -3600, 'pre_step': -61}[case]
        stamp = (NOW + timedelta(seconds=seconds)).isoformat()
        report['attempted_at'] = stamp
        for row in report['leagues']:
            row['last_verified_at'] = stamp
        with sqlite3.connect(db) as con:
            con.execute('UPDATE fbref_seasons SET scraped_at=?', (stamp,))
        if case == 'stale':
            kwargs['start'] = NOW - timedelta(hours=1)
    elif case == 'clock_naive':
        kwargs['start'] = NOW.replace(tzinfo=None)
    elif case == 'old_verification':
        first['last_verified_at'] = (NOW - timedelta(days=50)).isoformat()
    elif case == 'invalid_timestamp':
        stamp = report['attempted_at'].replace('T', ' ')
        report['attempted_at'] = stamp
        for row in report['leagues']:
            row['last_verified_at'] = stamp
    elif case == 'missing_pair':
        with sqlite3.connect(db) as con:
            con.execute("DELETE FROM fbref_fixtures WHERE league='France Ligue 1' AND home='Away'")
            con.execute("UPDATE fbref_seasons SET fixtures=1 WHERE league='France Ligue 1'")
    elif case == 'mixed_state':
        report['reason'] = 'http_403'
    elif case == 'previous_run':
        report['workflow_run'] = '101'
    elif case == 'no_run':
        monkeypatch.delenv('GITHUB_RUN_ID')
    elif case == 'database_missing':
        db.unlink()
    elif case == 'unreviewed_mls':
        monkeypatch.setattr('backend.services.forecast.completed_season.FORMATS', {})
    else:
        with sqlite3.connect(db) as con:
            con.execute({
                'database_stale': "UPDATE fbref_seasons SET scraped_at='2026-08-11T00:00:00Z'",
                'database_partial': "DELETE FROM fbref_fixtures WHERE league='USA MLS'",
                'database_error': "UPDATE fbref_seasons SET error='failed'",
                'foreign_season': "INSERT INTO fbref_fixtures(league,season,row_key,date,home,away) "
                                  "VALUES('USA MLS','2027-2028','later','2027-10-01','Home','Away')",
            }[case])
    assert invoke(**kwargs) == 1
    assert all(digest(p) == old for p, old in before.items())
    summary = (tmp_path / 'summary').read_text()
    assert 'Schedule input diagnostic' in summary and 'forecast blocked' in summary
    assert 'schedules verified' not in summary
    if case == '403':
        assert 'http_403' in summary
    if case == 'database_missing':
        assert not db.exists()
    if case == 'missing_pair':
        assert 'incomplete_schedule' in summary


def test_verified_input_gate_preserves_source_time_and_writes_only_status(publication, tmp_path):
    report, _, invoke, before = publication
    assert invoke() == 0
    status = tmp_path / STATUS
    assert json.loads(status.read_text()) == {**report, 'workflow_run': '102'}
    assert all(digest(p) == old for p, old in before.items() if p != status)
    assert 'does not certify result freshness' in (tmp_path / 'summary').read_text()


def test_promotion_write_error_retains_every_original(publication, monkeypatch):
    _, _, invoke, before = publication
    def deny(*_):
        raise PermissionError('injected failure')
    monkeypatch.setattr('backend.scripts.record_schedule_refresh.os.replace', deny)
    with pytest.raises(PermissionError, match='injected failure'):
        invoke()
    assert all(digest(p) == old for p, old in before.items())


def test_diagnostic_mode_cannot_update_published_status(publication, tmp_path, monkeypatch):
    from backend.scripts import record_schedule_refresh as gate
    _, _, _, before = publication
    monkeypatch.setattr(sys, 'argv', ['record', '--report', str(tmp_path / 'missing'),
                                     '--outcome', 'failure', '--output', str(tmp_path / STATUS)])
    with pytest.raises(SystemExit):
        gate.main()
    assert all(digest(p) == old for p, old in before.items())


@pytest.mark.parametrize('damage', ['absent', 'empty', 'old_history', 'old_evaluation', 'unrelated_index', None])
def test_stage_requires_the_entire_batch_before_any_upload(tmp_path, damage):
    steps = yaml.safe_load((ROOT / '.github/workflows/season_forecast.yml').read_text())['jobs']['forecast']['steps']
    shell = next(s['run'] for s in steps if s['name'].startswith('Stage the complete forecast'))
    subprocess.run(['git', 'init', '-q'], cwd=tmp_path, check=True)
    for name in PUBLIC:
        p = tmp_path / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text('prior')
    subprocess.run(['git', 'add', '--', *PUBLIC], cwd=tmp_path, check=True)
    subprocess.run(['git', '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
                    'commit', '-qm', 'prior'], cwd=tmp_path, check=True)
    for name in PUBLIC:
        (tmp_path / name).write_text('new')
    if damage == 'old_history':
        (tmp_path / PUBLIC[3]).write_text('prior')
    if damage == 'old_evaluation':
        (tmp_path / PUBLIC[-2]).write_text('prior')
    if damage == 'unrelated_index':
        (tmp_path / 'other').write_text('other')
        subprocess.run(['git', 'add', 'other'], cwd=tmp_path, check=True)
    last = tmp_path / PUBLIC[-1]
    if damage == 'absent':
        last.unlink()
    elif damage == 'empty':
        last.write_text('')
    result = subprocess.run(['bash', '-ec', shell], cwd=tmp_path, capture_output=True)
    staged = subprocess.check_output(['git', 'diff', '--cached', '--name-only'], cwd=tmp_path, text=True).splitlines()
    assert result.returncode == (1 if damage else 0)
    assert staged == (['other'] if damage == 'unrelated_index' else [] if damage else sorted(PUBLIC))


@pytest.mark.parametrize('case', ['missing', 'corrupt', 'old_run', 'degraded', 'lost_check', 'expired', 'fresh'])
def test_recheck_requires_the_same_current_status_and_never_repairs_it(publication, tmp_path, monkeypatch, case):
    from backend.scripts import record_schedule_refresh as gate
    _, _, invoke, before = publication
    assert invoke() == 0
    path = tmp_path / STATUS
    if case == 'missing':
        path.unlink()
    elif case == 'corrupt':
        path.write_text('{')
    elif case in ('old_run', 'degraded'):
        status = json.loads(path.read_text())
        status.update({'workflow_run': '101'} if case == 'old_run' else {'state': 'degraded'})
        path.write_text(json.dumps(status))
    elif case == 'lost_check':
        (tmp_path / 'raw.json').unlink()
    elif case == 'expired':
        class Later(datetime):
            @classmethod
            def now(cls, _tz=None):
                return NOW + timedelta(minutes=13)
        monkeypatch.setattr(gate, 'datetime', Later)
    prior = {p: digest(p) if p.exists() else None for p in before}
    monkeypatch.setattr(sys, 'argv', [*sys.argv, '--verify-only'])
    assert gate.main() == (0 if case == 'fresh' else 1)
    assert {p: digest(p) if p.exists() else None for p in before} == prior


@pytest.mark.parametrize('sims', ['0', '-1', '10 --no-snapshots', '1 --allow-missing-leagues', '2; exit 0', '20000'])
def test_dispatch_can_only_supply_one_positive_count(sims):
    workflow = yaml.load((ROOT / '.github/workflows/season_forecast.yml').read_text(), Loader=yaml.BaseLoader)
    step = next(s for s in workflow['jobs']['forecast']['steps'] if s['name'] == 'Generate season forecast')
    assert step['env']['SIMS'] == "${{ inputs.sims || '20000' }}"
    assert '${{' not in step['run']
    stub = 'python() { printf "%s\\n" "$@"; }\n'
    result = subprocess.run(['/bin/bash', '-ec', stub + step['run']], env={'SIMS': sims, 'PATH': ''},
                            capture_output=True, text=True)
    if sims == '20000':
        assert result.returncode == 0
        assert result.stdout.splitlines() == ['-m', 'backend.scripts.forecast_season', '--sims', sims]
    else:
        assert result.returncode == 1 and 'forecast_season' not in result.stdout
