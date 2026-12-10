"""Ordnet Level innerhalb jedes Zehnerblocks nach gemessener Schwierigkeit:
das schwerste auf Platz 10 (sehr schwer), das zweitschwerste auf Platz 6 (schwer).
Fest bleiben: Typ-Level (Zeit, Eng, Groß, Nacht, Präzision), das erste Level jedes Blocks
und in Blöcken mit neuer Mechanik zusätzlich Platz 2 und 3 (Kennenlernen).
Schreibt genprogress (umsortiert) und js/data/levels.js."""
import json, sys
ROOT = sys.argv[1]
P = ROOT + '/js/data/genprogress.js'
d = json.load(open(P, encoding='utf8'))
done = {int(k): v for k, v in d['done'].items()}
st = {int(k): v for k, v in d['stats'].items()}
INTRO = {21, 41, 61, 81, 101, 151, 201, 251, 301, 351, 401, 451, 501, 601, 701, 801, 901,
         1001, 1101, 1201, 1301, 1401, 1501, 1601, 1701, 1801, 1901}

def score(s):
    return s['traps'] * 10 + s['n'] - s.get('human', 0) * 20

moved = 0
for b in range(1, 200):
    lv = [b * 10 + j + 1 for j in range(10)]
    fixed = {lv[0]} if lv[0] in INTRO else set()
    pool = [n for n in lv if n not in fixed and done[n].get('type') in (None, 'final')]
    if lv[5] not in pool or lv[9] not in pool:
        continue
    # Inhalte (Level + Stats) nach Schwierigkeit sortieren, leichteste zuerst
    items = sorted(((done[n], st[n]) for n in pool), key=lambda x: score(x[1]))
    slots = [n for n in pool if n not in (lv[5], lv[9])]  # normale Plätze in Reihenfolge
    order = slots + [lv[5], lv[9]]
    # normale Plätze: ursprüngliche Reihenfolge der übrigen Inhalte beibehalten
    rest = items[:-2]
    rest.sort(key=lambda x: x[0]['id'])
    assign = rest + items[-2:]
    for n, (l, s) in zip(order, assign):
        if l['id'] != n:
            moved += 1
        l = dict(l)
        l.pop('type', None)
        l['id'] = n
        if n % 20 == 0:
            l['type'] = 'final'
        done[n] = l
        st[n] = s
print('verschoben:', moved)
d['done'] = {str(k): done[k] for k in sorted(done)}
d['stats'] = {str(k): st[k] for k in sorted(st)}
json.dump(d, open(P, 'w', encoding='utf8'), ensure_ascii=False)

# Schlüssel-Reihenfolge: id zuerst wie im Generator
lines = []
for n in range(1, 2001):
    l = done[n]
    l = {'id': n, **{k: v for k, v in l.items() if k != 'id'}}
    lines.append('  ' + json.dumps(l, ensure_ascii=False, separators=(',', ':')))
body = ('// AUTOMATISCH ERZEUGT von tools/levelgen.html – nicht von Hand bearbeiten.\n'
        '// Jedes Level enthält eine nachgespielte Lösung (sol), lösbar ohne Boni.\n'
        'export const LEVELS = [\n' + ',\n'.join(lines) + '\n];\n')
open(ROOT + '/js/data/levels.js', 'w', encoding='utf8', newline='\n').write(body)
print('levels.js geschrieben')
