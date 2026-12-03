# Pezzi comuni ai generatori dei capitoli della campagna (scripts/campaign-ch2.py e seguenti): battute della regia in
# src/data/campaign.json scritte come funzioni brevi.
import json, pathlib

P = pathlib.Path(__file__).resolve().parent.parent / 'src/data/campaign.json'


def say(title, text, touch=None, pose='point'):
    a = {'a': 'say', 'title': title, 'text': text, 'pose': pose}
    if touch: a['touch'] = touch
    return a


def coach(do, text=None, touch=None, at=None):
    a = {'a': 'coach', 'do': do}
    if at: a['at'] = at
    if text: a['text'] = text
    if touch: a['touch'] = touch
    return a


def note(text, touch=None):
    return coach('note', text, touch or text)


def cam(at, zoom=None):
    return {'a': 'camera', 'at': at, **({'zoom': zoom} if zoom else {})}


mark = lambda i, at, text, tone='goal': {'a': 'mark', 'id': i, 'at': at, 'text': text, 'tone': tone}
unmark = lambda i: {'a': 'unmark', 'id': i}
arrow = lambda i, a, b, tone='goal': {'a': 'arrow', 'id': i, 'from': a, 'to': b, 'tone': tone}
unarrow = lambda i: {'a': 'unarrow', 'id': i}
unlock = lambda *ui: {'a': 'unlock', 'ui': list(ui)}
spawn = lambda side, at, army: {'a': 'spawn', 'side': side, 'at': at, 'army': army}
wake = {'a': 'ai', 'on': True}


def beat(on, *do, id=None, need=None):
    # la camera mostra qualcosa al centro: la scheda del generale va in basso per non coprirlo
    if any(a['a'] == 'camera' for a in do):
        for a in do:
            if a['a'] == 'say': a['low'] = True
    b = {'on': on, 'do': list(do)}
    if id: b['id'] = id
    if need: b['need'] = need
    return b


def write_chapter(index, intro, missions):
    d = json.loads(P.read_text())
    ch = d['chapters'][index]
    ch['intro'] = intro
    ch['missions'] = missions
    P.write_text(json.dumps(d, indent=2, ensure_ascii=False) + '\n')
    print(f'chapter {index + 1}:', [m['id'] for m in missions])
