#!/usr/bin/env python3
"""The demo's admin and its sample database, made through the business-intelligence app's own API, from this machine
(Python's standard library only; nothing is fetched from anywhere but the demo itself):

    python3 -I demo/metabase-demo.py <address> < input       (two lines: the admin's password, the sample reader's)

- the admin (admin@example.com), made through the app's setup API with its setup token, instead of its setup wizard,
  with the password read on the input (12 characters or more): the app has no admin before, so no default stays; a
  second run signs in with it and changes nothing;
- anonymous tracking off in the app's own settings too;
- the sample database "Allotment Society" (the demo's PostgreSQL database "allotment", read as allotment_reader, its
  password on the input), added when it is not there, and its tables synced.

It prints "The demo: ..." and never a password.
"""
import json
import sys
import time
import urllib.error
import urllib.request

BASE = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://127.0.0.1:8794'
EMAIL = 'admin@example.com'


def call(method, path, data=None, session=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(data).encode() if data is not None else None)
    req.add_header('Content-Type', 'application/json')
    if session:
        req.add_header('X-Metabase-Session', session)
    try:
        with urllib.request.urlopen(req, timeout=120) as res:
            body = res.read().decode() or '{}'
            return res.status, (json.loads(body) if body.strip().startswith(('{', '[')) else {})
    except urllib.error.HTTPError as e:
        return e.code, {}


def main():
    password = sys.stdin.readline().strip()
    reader = sys.stdin.readline().strip()
    if len(password) < 12 or len(reader) < 12:
        raise SystemExit('The demo passwords must be 12 characters or more.')
    status, props = call('GET', '/api/session/properties')
    token = props.get('setup-token') if isinstance(props, dict) else None
    said = 'already made'
    if token and not props.get('has-user-setup'):
        status, _ = call('POST', '/api/setup', {
            'token': token,
            'user': {'first_name': 'Demo', 'last_name': 'Admin', 'email': EMAIL, 'password': password, 'site_name': 'Allotment Society'},
            'prefs': {'site_name': 'Allotment Society', 'site_locale': 'en', 'allow_tracking': False},
        })
        if status != 200:
            raise SystemExit(f'The admin could not be made through the setup API (the app answered {status}).')
        said = 'made through the setup API'
    status, body = call('POST', '/api/session', {'username': EMAIL, 'password': password})
    if status != 200:
        raise SystemExit(f'The admin could not sign in with the demo password (the app answered {status}).')
    session = body['id']
    call('PUT', '/api/setting/anon-tracking-enabled', {'value': False}, session)
    status, dbs = call('GET', '/api/database', session=session)
    dbs = dbs.get('data', []) if isinstance(dbs, dict) else dbs
    db = next((d for d in dbs if d.get('name') == 'Allotment Society'), None)
    if not db:
        status, db = call('POST', '/api/database', {
            'engine': 'postgres', 'name': 'Allotment Society',
            'details': {'host': 'db', 'port': 5432, 'dbname': 'allotment', 'user': 'allotment_reader', 'password': reader, 'ssl': False},
            'is_full_sync': True,
        }, session)
        if status != 200:
            raise SystemExit(f'The sample database could not be added (the app answered {status}).')
    # Its tables, once synced.
    tables = []
    for _ in range(60):
        status, meta = call('GET', f'/api/database/{db["id"]}/metadata', session=session)
        tables = sorted(t['display_name'] for t in (meta.get('tables') or []))
        if len(tables) >= 3:
            break
        time.sleep(2)
    call('DELETE', '/api/session', session=session)
    print(f'The demo: the admin {said}; the sample database "Allotment Society" with {len(tables)} tables ({", ".join(tables)}).')


if __name__ == '__main__':
    main()
