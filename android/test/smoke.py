"""Tries the Android app in a running emulator: python3 android/test/smoke.py Budget-android.apk

Goes through what a person would do: start fresh, load a budget.db, reopen the app, save a copy,
and connect to a server. Needs adb and a built server (npm run build). Screenshots go to android/test/out.
"""
import os, re, sqlite3, subprocess, sys, tempfile, time, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET

APP = 'com.yelrambob.budget'
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'android', 'test', 'out')
os.makedirs(OUT, exist_ok=True)


def adb(*args, check=True):
    r = subprocess.run(['adb', *args], capture_output=True, timeout=120)
    if check and r.returncode:
        raise RuntimeError(f'adb {args}: {r.stdout + r.stderr}')
    return r.stdout


def screenshot(name):
    with open(os.path.join(OUT, name + '.png'), 'wb') as f:
        f.write(adb('exec-out', 'screencap', '-p'))


def nodes():
    raw = adb('exec-out', 'uiautomator', 'dump', '/dev/tty', check=False).decode('utf8', 'replace')
    end = raw.rfind('</hierarchy>')
    if end < 0:
        return []
    out = []
    for n in ET.fromstring(raw[raw.index('<'):end + 12]).iter('node'):
        box = list(map(int, re.findall(r'-?\d+', n.get('bounds'))))
        out.append((n.get('text') or n.get('content-desc') or '', box))
    return out


def wait_for(pattern, timeout=60):
    """The center of the first thing on screen whose text matches."""
    end = time.time() + timeout
    seen = []
    while time.time() < end:
        seen = nodes()
        for text, (x1, y1, x2, y2) in seen:
            if re.search(pattern, text) and x2 > x1 and y2 > y1:
                return (x1 + x2) // 2, (y1 + y2) // 2
        time.sleep(0.5)
    raise AssertionError(f'Never saw {pattern!r}. On screen: {[t for t, _ in seen if t]}')


def tap(pattern, timeout=60):
    x, y = wait_for(pattern, timeout)
    adb('shell', 'input', 'tap', str(x), str(y))


def launch(action='android.intent.action.MAIN'):
    adb('shell', 'am', 'start', '-W', '-a', action, '-n', f'{APP}/.MainActivity')


def pick(name):
    """From the options menu, load a file with Android's file picker."""
    tap('Load budget.db')
    tap('(?i)pick a file')
    wait_for('Show roots')  # Budget's own Settings page also says "budget.db", so be sure the picker is open
    tap(f'^{re.escape(name)}$')


def server_pid():
    return adb('shell', 'pidof', f'{APP}:node', check=False).decode().strip()


def step(text):
    print('==', text, flush=True)


def put(name, content):
    """Put a file in the phone's Download folder, and have Android notice it so the file picker lists it."""
    with tempfile.NamedTemporaryFile() as f:
        f.write(content)
        f.flush()
        os.chmod(f.name, 0o644)
        for attempt in range(20):  # shared storage can take a moment to be ready after boot
            try:
                adb('push', f.name, f'/sdcard/Download/{name}')
                break
            except RuntimeError:
                if attempt == 19:
                    raise
                time.sleep(2)
    adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.MEDIA_SCANNER_SCAN_FILE',
        '-d', f'file:///sdcard/Download/{name}')


def start_server(data):
    env = {**os.environ, 'DATA_DIR': data, 'PORT': '3000'}
    p = subprocess.Popen(['node', os.path.join(ROOT, 'build')], env=env)
    for _ in range(50):
        try:
            urllib.request.urlopen('http://127.0.0.1:3000/api/status').close()
            return p
        except OSError:
            time.sleep(0.2)
    raise RuntimeError('The test server did not start')


def add_bill(name):
    body = urllib.parse.urlencode({'name': name, 'amount': '1234.50', 'category_id': '1', 'frequency': 'monthly',
                                   'start_date': '2026-01-05', 'kind': 'fixed', 'active': '1'}).encode()
    urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:3000/bills/new?/save', body,
                                                  {'Origin': 'http://127.0.0.1:3000'})).close()


def main(apk):
    data = tempfile.mkdtemp()
    server = start_server(data)
    try:
        add_bill('Rent from PC')
        # What you'd get by copying budget.db off a computer: still marked for write-ahead logging.
        db = sqlite3.connect(os.path.join(data, 'budget.db'))
        db.execute('PRAGMA wal_checkpoint(TRUNCATE)')
        db.close()
        with open(os.path.join(data, 'budget.db'), 'rb') as f:
            assert f.read(20)[18] == 2, 'the test file should be in WAL mode'
            f.seek(0)
            put('budget.db', f.read())
        add_bill('Only on server')

        adb('install', '-r', apk)
        adb('root')
        adb('wait-for-device')

        step('Start fresh on the phone')
        launch()
        wait_for('Connect to my server')
        screenshot('1-setup')
        tap('Start fresh on this phone')
        wait_for('Income', 90)
        time.sleep(1)
        screenshot('2-fresh')

        step('Other apps cannot read it')
        run = adb('shell', 'cat', f'/data/data/{APP}/files/budget/run.json').decode()
        port = re.search(r'"port":(\d+)', run)[1]
        adb('forward', 'tcp:3999', f'tcp:{port}')
        try:
            urllib.request.urlopen('http://127.0.0.1:3999/')
            raise AssertionError('The server answered without its key')
        except urllib.error.HTTPError as e:
            assert e.code == 403, e.code

        step('Open the options from the Settings page')
        tap('^Settings$')
        tap('Phone app options')
        wait_for('Your budget is on this phone')
        screenshot('3-options')

        step('Load budget.db from the computer')
        pick('budget.db')
        wait_for('Rent from PC', 90)
        for _ in range(2):  # stopping and restarting the server has to work every time
            old = server_pid()
            launch(f'{APP}.OPTIONS')
            pick('budget.db')
            end = time.time() + 60
            while server_pid() in ('', old):
                assert time.time() < end, 'The server was not restarted to load the file'
                time.sleep(0.5)
            wait_for('Rent from PC', 90)
        time.sleep(1)
        screenshot('4-loaded')

        step('Still there after the app is closed')
        adb('shell', 'am', 'force-stop', APP)
        launch()
        wait_for('Rent from PC', 90)

        step('Restarts after Android stops the server')
        adb('shell', 'kill', '-9', server_pid())
        time.sleep(2)
        wait_for('Rent from PC', 90)

        step('Refuse a file that is not a budget')
        put('other.db', b'hello')
        launch(f'{APP}.OPTIONS')
        pick('other.db')
        wait_for("can't be used")
        tap('^OK$')
        wait_for('Rent from PC')

        step('Save a copy')
        launch(f'{APP}.OPTIONS')
        tap('Save a copy')
        tap('(?i)^save$')
        wait_for('Rent from PC')
        time.sleep(3)
        names = adb('shell', 'ls', '/sdcard/Download').decode().splitlines()
        copy = next(f for f in names if f.startswith('budget') and f != 'budget.db')
        adb('pull', f'/sdcard/Download/{copy}', os.path.join(data, 'copy.db'))
        db = sqlite3.connect(os.path.join(data, 'copy.db'))
        assert db.execute('PRAGMA integrity_check').fetchone() == ('ok',)
        assert db.execute('SELECT name FROM bills').fetchall() == [('Rent from PC',)]
        db.close()

        step('Connect to a server')
        launch(f'{APP}.OPTIONS')
        tap('Connect to my server')
        wait_for('Server address')
        adb('shell', 'input', 'text', '10.0.2.2')
        tap('(?i)^connect$')
        wait_for('Only on server')
        screenshot('5-server')

        step('Say so when the server is off')
        server.kill()
        server.wait()
        adb('shell', 'am', 'force-stop', APP)
        launch()
        wait_for("Can't reach your server")
        screenshot('6-server-off')

        step('Back to the phone, data intact')
        tap('Phone app options')
        tap('Use this phone instead')
        tap('Use the budget on this phone')
        wait_for('Rent from PC', 90)
        print('All good.')
    except BaseException:
        screenshot('failed')
        log = adb('logcat', '-d', '-t', '5000', check=False).decode('utf8', 'replace')
        with open(os.path.join(OUT, 'logcat.txt'), 'w') as f:
            f.write(log)
        print('\n'.join([line for line in log.splitlines() if 'budget' in line.lower()][-80:]))
        for name in ('node.log', 'error.txt'):
            print(name, adb('shell', 'cat', f'/data/data/{APP}/files/budget/{name}', check=False).decode())
        raise
    finally:
        server.kill()


main(sys.argv[1])
