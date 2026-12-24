#!/usr/bin/env python3
"""Record every line the game speaks as small audio clips, using this Mac's voices.

    python3 tools/make_voices.py            # picks the best Premium/Enhanced voices installed
    python3 tools/make_voices.py --captain "Jamie (Premium)" --parrot "Zoe (Premium)"
    python3 tools/make_voices.py --force    # re-record everything

Each sentence is recorded once per speaker and saved as voices/<key>.mp3, where key is a
32-bit FNV-1a hash of "c:" (captain) or "p:" (parrot) plus the sentence, exactly as the game
computes it. voices/index.json lists the clips; the game falls back to the device's own
speech for any line without a clip.
"""
import argparse, concurrent.futures as cf, json, os, re, subprocess, sys, tempfile, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'voices')
CAPTAINS = ['Jamie (Premium)', 'Lee (Premium)', 'Oliver (Premium)', 'Daniel (Premium)', 'Evan (Premium)', 'Nathan (Premium)',
            'Jamie (Enhanced)', 'Daniel (Enhanced)', 'Oliver (Enhanced)', 'Lee (Enhanced)', 'Evan (Enhanced)', 'Nathan (Enhanced)', 'Tom (Enhanced)']
PARROTS = ['Zoe (Premium)', 'Matilda (Premium)', 'Ava (Premium)', 'Serena (Premium)', 'Zoe (Enhanced)', 'Kate (Enhanced)',
           'Samantha (Enhanced)', 'Allison (Enhanced)', 'Ava (Enhanced)', 'Karen (Enhanced)', 'Moira (Enhanced)']


def fnv(s):
    h = 0x811c9dc5
    for ch in s:
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xffffffff
    return '%08x' % h


def clean(s):
    # same as the game: keep letters, numbers, spaces and ! ? , . '
    return ''.join(c for c in s if unicodedata.category(c)[0] in 'LN' or c.isspace() or c in "!?,.'")


def sentences(s):
    return [b.strip() for b in re.findall(r"[^!?.]+[!?.]*", clean(s)) if b.strip()]


def lines(html):
    js = html[max(0, html.find('<script>')):]
    spans = []
    for start, end in [('const ECHO={', '};'), ('const POLLY=[', '];'), ('const POLLY_HOLI={', '};'), ('function parrotTalk(){', '\n}')]:
        i = js.find(start)
        if i >= 0:
            spans.append((i, js.index(end, i)))
    out = set()
    for m in re.finditer(r"'((?:[^'\\\n]|\\.)*)'", js):
        raw = m.group(1).replace("\\'", "'")
        txt = raw.strip()
        if not txt or not txt[0].isalpha() or not re.search(r'[a-z]', txt) or not re.search(r'[!?.]$', txt):
            continue
        if re.search(r'[{}=<>/\\();\[\]]', txt) or len(txt) > 160:
            continue
        parrot = txt.lower().startswith('squawk') or any(a <= m.start() <= b for a, b in spans)
        for b in sentences(txt):
            out.add(('p' if parrot else 'c', b))
    return sorted(out)


def installed():
    names = []
    for row in subprocess.run(['say', '-v', '?'], capture_output=True, text=True).stdout.splitlines():
        m = re.match(r'^(.+?)\s{2,}[a-z]{2}_[A-Z]{2}', row)
        if m:
            names.append(m.group(1).strip())
    return names


def record(job):
    who, text, voice, path = job
    with tempfile.TemporaryDirectory() as tmp:
        aiff = os.path.join(tmp, 'a.aiff')
        short = len(text.split()) <= 2  # one- or two-word shouts come out clipped at full speed
        rate = ('120' if short else '172') if who == 'c' else ('110' if short else '190')
        subprocess.run(['say', '-v', voice, '-r', rate, '-o', aiff, text], check=True)
        sr = int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate',
                                 '-of', 'default=nw=1:nk=1', aiff], capture_output=True, text=True).stdout.strip() or 22050)
        trim = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse'
        if who == 'c':  # a touch deeper and warmer for the pirate captain
            fx = f'asetrate={sr}*0.92,aresample={sr},atempo=1.087,bass=g=3,{trim}'
        else:           # small, high and quick for the parrot
            fx = f'asetrate={sr}*1.45,aresample={sr},atempo=0.79,highpass=f=250,{trim}'
        wav = os.path.join(tmp, 'b.wav')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', aiff, '-af', fx, '-ac', '1', '-ar', '24000', wav], check=True)
        d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav],
                                 capture_output=True, text=True).stdout)
        stretch = f'atempo={max(0.5, d / 0.4):.3f}' if d < 0.4 else 'anull'  # draw out tiny shouts like "Aah!"
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', stretch, '-c:a', 'libmp3lame', '-b:a', '48k', path], check=True)
    return path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--captain'); ap.add_argument('--parrot')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--allow-basic', action='store_true', help='use the basic voices if no Premium/Enhanced ones are installed')
    a = ap.parse_args()
    have = installed()
    cap = a.captain or next((v for v in CAPTAINS if v in have), None)
    par = a.parrot or next((v for v in PARROTS if v in have), None)
    if a.allow_basic:
        cap = cap or 'Daniel'; par = par or 'Karen'
    if not cap or not par:
        sys.exit('No Premium or Enhanced voices found. Download some in System Settings > Accessibility > Spoken Content > '
                 'System voice > Manage Voices, or pass --allow-basic.\nInstalled: ' + ', '.join(have))
    os.makedirs(OUT, exist_ok=True)
    idx_path = os.path.join(OUT, 'index.json')
    old = json.load(open(idx_path)) if os.path.exists(idx_path) else {}
    same = old.get('voices') == {'c': cap, 'p': par} and not a.force
    items = sorted({l for f in ('3d/game.js', '2d/index.html') for l in lines(open(os.path.join(ROOT, f)).read())})
    jobs, keys = [], []
    for who, text in items:
        k = fnv(who + ':' + text)
        keys.append(k)
        path = os.path.join(OUT, k + '.mp3')
        if same and os.path.exists(path):
            continue
        jobs.append((who, text, cap if who == 'c' else par, path))
    print(f'captain: {cap}   parrot: {par}   lines: {len(items)}   to record: {len(jobs)}')
    with cf.ThreadPoolExecutor(6) as ex:
        for i, _ in enumerate(ex.map(record, jobs), 1):
            if i % 25 == 0 or i == len(jobs):
                print(f'  {i}/{len(jobs)}')
    for f in os.listdir(OUT):  # drop clips for lines the game no longer says
        if f.endswith(('.m4a', '.mp3')) and f[:-4] not in keys:
            os.remove(os.path.join(OUT, f))
    json.dump({'voices': {'c': cap, 'p': par}, 'keys': sorted(keys)}, open(idx_path, 'w'), indent=0)
    print('done:', len(keys), 'clips in voices/')


if __name__ == '__main__':
    main()
