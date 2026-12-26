#!/usr/bin/env python3
"""wmget.py — the ONE guarded door to the two Wikimedia hosts that answer this machine (version 2, 2026-12-26 18:00 UTC).

  python3 -I wmget.py <url> <outfile> [--max-wait SECONDS]        (default 180; a background loop may pass up to 1500)

Allowed:  https://commons.wikimedia.org/wiki/File:<name>          (ordinary page, no query)
          https://commons.wikimedia.org/wiki/Category:<name>      (ordinary page, no query)
          https://thumb.wikimedia.org/wikipedia/(commons|ja)/thumb/<x>/<xy>/<File>/<N>px-<File>   N = 330, 500, 960, 1280
Everything else is refused here, before any request.

WHAT IS KNOWN ABOUT THESE HOSTS (measured 2026-12-26): both answer "429 Too many requests" to roughly four of ten
requests from this machine, whatever our own pace — the limit is counted per outgoing address, and that address is shared
with many other users. So a request is a lottery ticket: refusals are normal, patience is the only tool, and every picture
is precious. Fetch only what is needed.

What this door guarantees, for all callers on this machine together:
  - one request at a time (a lock); at least 4 s between requests to thumb, 15 s to commons
  - the client name with the one contact the owner allowed, and nothing else about the owner
  - every address is fetched once (cache), every request is logged (../wm-requests.log)
  - after a refusal the host rests: 10, 20, 40, 80, 160, 300, 300 s (the server asks for 1 s); the 8th refusal in a row
    brings a rest of 20 minutes; three such long rests without one success in between close the host for this run.

Exit codes: 0 ok (or from cache) | 2 address not allowed | 3 refused just now (429/503): the host rests, try again later
            4 other HTTP status (404, 400 …: do not try this address again) | 5 host closed for this run
            6 busy (another caller held the door for the whole wait) | 7 the host is resting longer than --max-wait
"""
import sys, os, re, time, json, fcntl, subprocess, hashlib, shutil, urllib.parse

BASE = '/tmp/claude-0/s/543019230490/scratchpad/stn'
UA = 'TokyoWalkStationFacts/0.1 (https://laxiel.com/tokyo-walk/)'
RULES = {
    'commons.wikimedia.org': (15.0, re.compile(r'^/wiki/(Category|File):[^?#]+$')),
    'thumb.wikimedia.org': (4.0, re.compile(r'^/wikipedia/(commons|ja)/thumb/[0-9a-f]/[0-9a-f]{2}/[^/?#]+/(?:[a-z0-9]+-)*(330|500|960|1280)px-[^/?#]+$')),
}
RESTS = [10, 20, 40, 80, 160, 300, 300]      # after the 1st … 7th refusal in a row
LONG_AT, LONG_REST, MAX_LONG = 8, 1200, 3
LOCKS = BASE + '/locks'
CACHE = BASE + '/cache/wm'
LOG = BASE + '/wm-requests.log'


def log(host, status, size, url, note=''):
    with open(LOG, 'a', encoding='utf-8') as f:
        f.write('%s\t%s\t%s\t%s\t%s\t%s\n' % (time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), host, status, size, url, note))


def readnum(path, default=0.0):
    try:
        return float(open(path).read().strip())
    except Exception:
        return default


def load(host):
    try:
        st = json.load(open(LOCKS + '/' + host + '.v2.json'))
    except Exception:
        st = {}
    return {'refusals': int(st.get('refusals', 0)), 'long': int(st.get('long', 0)),
            'rest_until': float(st.get('rest_until', 0)), 'closed': st.get('closed', '')}


def save(host, st):
    tmp = LOCKS + '/' + host + '.v2.json.tmp%d' % os.getpid()
    with open(tmp, 'w') as f:
        json.dump(st, f)
    os.replace(tmp, LOCKS + '/' + host + '.v2.json')


def stamp(t):
    return time.strftime('%H:%M:%SZ', time.gmtime(t))


def main():
    args = sys.argv[1:]
    maxwait = 180.0
    if '--max-wait' in args:
        i = args.index('--max-wait')
        maxwait = min(1500.0, float(args[i + 1]))
        del args[i:i + 2]
    if len(args) != 2:
        print(__doc__)
        return 2
    url, out = args
    u = urllib.parse.urlsplit(url)
    if u.scheme != 'https' or u.query or u.fragment or u.hostname not in RULES or u.port not in (None, 443) or u.username:
        print('NOT ALLOWED (host, scheme or query): ' + url)
        return 2
    host = u.hostname
    gap, pat = RULES[host]
    if not pat.match(u.path):
        print('NOT ALLOWED (path): ' + url)
        return 2
    os.makedirs(LOCKS, exist_ok=True)
    os.makedirs(CACHE, exist_ok=True)
    key = CACHE + '/' + hashlib.sha1(url.encode('utf-8')).hexdigest()

    def cached():
        if os.path.exists(key) and os.path.getsize(key) > 0:
            shutil.copyfile(key, out)
            print('cached %d bytes' % os.path.getsize(key))
            return True
        return False

    if cached():
        return 0
    deadline = time.time() + maxwait
    lock = open(LOCKS + '/wikimedia.lock', 'w')
    held = False
    try:
        while True:
            # the door: one caller at a time
            while True:
                try:
                    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    held = True
                    break
                except OSError:
                    if time.time() > deadline:
                        print('BUSY: another caller held the door; try again')
                        return 6
                    time.sleep(0.5)
            if cached():                      # fetched by another caller while we waited
                return 0
            st = load(host)
            if st['closed']:
                print('HOST CLOSED for this run (since %s): %s' % (st['closed'], host))
                return 5
            now = time.time()
            # the older callers of the trial write <host>.pause: respect their rest as well
            rest = max(st['rest_until'], readnum(LOCKS + '/' + host + '.pause')) - now
            need = max(rest, readnum(LOCKS + '/' + host + '.last') + gap - now, 0.0)
            if need <= 0:
                break
            fcntl.flock(lock, fcntl.LOCK_UN)   # never hold the door while resting
            held = False
            if now + need > deadline:
                print('RESTING until %s; try again then' % stamp(now + need))
                return 7
            time.sleep(min(need, 2.0))

        tmp = key + '.tmp%d' % os.getpid()
        hdr = tmp + '.hdr'
        r = subprocess.run(['curl', '-sS', '-m', '60', '--compressed', '-A', UA, '-D', hdr, '-o', tmp, '-w', '%{http_code}', url],
                           capture_output=True, text=True)
        now = time.time()
        open(LOCKS + '/' + host + '.last', 'w').write(str(now))
        status = (r.stdout or '').strip()[-3:] or '000'
        size = os.path.getsize(tmp) if os.path.exists(tmp) else 0
        if status == '200' and size > 0:
            os.replace(tmp, key)
            shutil.copyfile(key, out)
            st.update(refusals=0, long=0, rest_until=0)
            save(host, st)
            log(host, status, size, url)
            try:
                os.remove(hdr)
            except OSError:
                pass
            print('200 %d bytes' % size)
            return 0
        for f in (tmp, hdr):
            try:
                os.remove(f)
            except OSError:
                pass
        if status in ('429', '503'):
            n = st['refusals'] + 1
            if n >= LONG_AT:
                st['long'] += 1
                rest = LONG_REST
                n = LONG_AT - 3                 # after the long rest, three more refusals in a row bring the next one
                note = 'long rest %d of %d' % (st['long'], MAX_LONG)
            else:
                rest = RESTS[min(n, len(RESTS)) - 1]
                note = 'refusal %d in a row' % n
            st['refusals'] = n
            st['rest_until'] = now + rest
            if st['long'] >= MAX_LONG:
                st['closed'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(now))
            save(host, st)
            log(host, status, size, url, '%s; rest %d s%s' % (note, rest, '; HOST CLOSED' if st['closed'] else ''))
            if st['closed']:
                print('REFUSED %s; the host is now CLOSED for this run' % status)
                return 5
            print('REFUSED %s (%s); the host rests until %s; try again then' % (status, note, stamp(now + rest)))
            return 3
        if status[:1] in ('3', '4'):          # the host answered (not found, bad request …): the run of refusals is over
            st.update(refusals=0, long=0, rest_until=0)
            save(host, st)
        log(host, status, size, url, (r.stderr or '').strip()[:120])
        print('HTTP ' + status + ' ' + (r.stderr or '').strip()[:200])
        return 4
    finally:
        if held:
            try:
                fcntl.flock(lock, fcntl.LOCK_UN)
            except OSError:
                pass
        lock.close()


if __name__ == '__main__':
    sys.exit(main())
