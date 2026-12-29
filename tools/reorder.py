"""Ordnet Level innerhalb jedes Zehnerblocks nach gemessener Schwierigkeit und schreibt
js/data/levels.js.

Eingabe: js/data/genprogress.js (unsortiertes Ergebnis von levelgen.html?auto=1) und, falls
vorhanden, js/data/genfinal.js (neu erzeugte Abschlusslevel, levelgen.html?auto=1&only=final).
js/data/genkeep.js (optional) enthält ganze Zehnerblöcke, die unverändert veröffentlicht bleiben,
weil das neue Abschlusslevel dort mindestens zwei Fallen weniger hätte (v1.1.9).
Alle Eingaben bleiben unverändert; die sortierten Stats landen in js/data/gensorted.js
(für Prüfungen). Keine dieser Dateien gehört ins Repo.

- Normale Blöcke: das schwerste Level auf Platz 10 (sehr schwer), das zweitschwerste auf Platz 6.
- Blöcke mit Abschlusslevel (Platz 20): das Abschlusslevel bleibt fest (es trägt die Mechaniken
  des Kapitels), das schwerste übrige Level kommt auf Platz 6.
- Fest bleiben außerdem Typ-Level (Zeit, Eng, Groß, Nacht, Präzision) und das
  Einführungslevel einer neuen Mechanik.
Schwierigkeit = Fallen × 10 + LKWs − Gewinnquote des simulierten Spielers × 20.

Aufruf: python tools/reorder.py <Projektordner>"""
import json, os, sys
ROOT = sys.argv[1]
D = ROOT + '/js/data/'
d = json.load(open(D + 'genprogress.js', encoding='utf8'))
done = {int(k): v for k, v in d['done'].items()}
st = {int(k): v for k, v in d['stats'].items()}
if os.path.exists(D + 'genfinal.js'):
    f = json.load(open(D + 'genfinal.js', encoding='utf8'))
    for k, v in f['done'].items():
        done[int(k)] = v
        st[int(k)] = f['stats'][k]
    print('Abschlusslevel übernommen:', len(f['done']))
INTRO = {21, 41, 61, 81, 101, 151, 201, 251, 301, 351, 401, 451, 501, 601, 701, 801, 901,
         1001, 1101, 1201, 1301, 1401, 1501, 1601, 1701, 1801, 1901}


def score(s):
    return s['traps'] * 10 + s['n'] - s.get('human', 0) * 20


moved = 0
for b in range(1, 200):
    lv = [b * 10 + j + 1 for j in range(10)]
    final = lv[9] % 20 == 0
    fixed = {lv[0]} if lv[0] in INTRO else set()
    if final:
        fixed.add(lv[9])
    pool = [n for n in lv if n not in fixed and done[n].get('type') is None]
    hard = [lv[5]] if final else [lv[5], lv[9]]
    if any(h not in pool for h in hard):
        continue
    items = sorted(((done[n], st[n]) for n in pool), key=lambda x: score(x[1]))
    k = len(hard)
    slots = [n for n in pool if n not in hard]
    rest = sorted(items[:-k], key=lambda x: x[0]['id'])  # normale Plätze: alte Reihenfolge
    for n, (l, s) in zip(slots + hard, rest + items[-k:]):
        if l['id'] != n:
            moved += 1
        l = {**l, 'id': n}
        l.pop('type', None)
        done[n] = l
        st[n] = s
for n in range(20, 2001, 20):
    done[n] = {**done[n], 'type': 'final'}
if os.path.exists(D + 'genkeep.js'):
    kp = json.load(open(D + 'genkeep.js', encoding='utf8'))
    for k, v in kp['done'].items():
        done[int(k)] = v
        st[int(k)] = kp['stats'][k]
    print('unverändert behalten:', len(kp['done']))
print('verschoben:', moved)
json.dump({'stats': {str(k): st[k] for k in sorted(st)}, 'done': {str(k): done[k] for k in sorted(done)}},
          open(D + 'gensorted.js', 'w', encoding='utf8'), ensure_ascii=False)

lines = []
for n in range(1, 2001):
    l = done[n]
    l = {'id': n, **{k: v for k, v in l.items() if k != 'id'}}
    lines.append('  ' + json.dumps(l, ensure_ascii=False, separators=(',', ':')))
body = ('// AUTOMATISCH ERZEUGT von tools/levelgen.html – nicht von Hand bearbeiten.\n'
        '// Jedes Level enthält eine nachgespielte Lösung (sol), lösbar ohne Boni.\n'
        'export const LEVELS = [\n' + ',\n'.join(lines) + '\n];\n')
open(D + 'levels.js', 'w', encoding='utf8', newline='\n').write(body)
print('levels.js geschrieben')
