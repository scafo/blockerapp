# Capitolo V della campagna, The Advent (piano approvato il 3 dicembre 2026: tutta l'Europa, le tre potenze insieme, i
# Frammenti, tutto quello che si è imparato; battaglie enormi). Niente meccaniche nuove: teatri grandi quanto intere nazioni,
# due o tre potenze per missione, 40-60 reparti per parte. Uso: python3 scripts/campaign-ch5.py
from campaign_lib import say, coach, note, cam, mark, unmark, arrow, unarrow, unlock, spawn, wake, beat, write_chapter

THRONE, HOUSES, COUNCIL = 'imperium', 'aristocrazia', 'cabal'
PINSK, MARSH, GOMEL, ROVNO = [26.1, 52.1], [27.4, 51.6], [30.98, 52.43], [26.25, 50.62]
LODZ, WARSAW, LUBLIN, BYDGOSZCZ = [19.46, 51.76], [21.01, 52.23], [22.57, 51.25], [18.0, 53.12]
JOENSUU, LAKE, PETROZAVODSK = [29.76, 62.6], [32.6, 62.4], [34.35, 61.79]
PLZEN, PRAGUE, BRNO, DRESDEN = [13.38, 49.75], [14.42, 50.08], [16.6, 49.2], [13.74, 51.05]
GOTT, MILAN, ZURICH = [8.46, 46.54], [9.19, 45.46], [8.62, 47.49]
LEIPZIG, BERLIN, FRANKFURTODER, STETTIN = [12.37, 51.34], [13.4, 52.52], [14.55, 52.35], [14.55, 53.43]
LOCK = ['extract']

# ---------- 1: il primo Frammento ----------
m1 = {
    'id': 'c5m1', 'title': 'The Cold Marsh', 'kind': 'frammento', 'place': 'Polesia', 'image': 'front-4',
    'briefing': [
        'RADAR: A Fragment came down in the marshes last night. The ice is spreading. The Signal doubled.',
        'INTERCEPT: ...all units to the marsh. The Fragment belongs to the Throne. Ostrov.',
        'COMMAND: Get there first and hold the site until the Laboratory team is in.',
    ],
    'area': {'countries': ['Belarus', 'Ukraine', 'Poland'], 'box': [23.0, 49.6, 31.6, 53.6]},
    'you': {'at': PINSK, 'land': 10, 'army': {'fanteria': 22, 'corazzati': 8, 'artiglieria': 6, 'genio': 4, 'ricognitori': 4}, 'troops': 900, 'loot': 700},
    'enemies': [
        {'kind': 'empire', 'at': GOMEL, 'land': 40, 'civ': THRONE, 'army': {'fanteria': 26, 'corazzati': 8, 'artiglieria': 6, 'ricognitori': 3}, 'troops': 700},
        {'kind': 'bot', 'at': ROVNO, 'land': 8, 'army': {'fanteria': 4}, 'name': 'Marsh bands'},
    ],
    'level': 3, 'ai': {'graceMs': 0, 'offensiveFirstMs': 60000, 'offensiveEveryMs': 70000}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [MARSH], 'text': 'Reach the Fragment first: take the site'},
    'phases': [{'kind': 'hold', 'at': [MARSH], 'holdMs': 180000, 'text': 'Hold the Fragment site for three minutes'}],
    'stars': [{'kind': 'losses', 'n': 8, 'text': 'Lose at most 8 units'}, {'kind': 'keep', 'text': 'Never lose Pinsk'}],
    'reward': {'metallo': 800, 'benzina': 600, 'cibo': 800},
    'script': [
        beat({'on': 'start'}, cam(MARSH, 6), mark('frag', MARSH, 'Fragment site', 'goal'), arrow('t', GOMEL, MARSH, 'enemy'),
             say('The Fragment', 'Something fell from the sky into the marsh, and the Signal answered it. Whatever it is, the Throne wants it. '
                 'Get there first, then hold it while the Laboratory works. Everything you know, nothing new: this is the real war.',
                 pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unarrow('t'),
             say('Hold', 'The site is ours. The Throne will throw everything at it for three minutes. Lines, bunkers, reserves.', pose='warn')),
    ],
}

# ---------- 2: tre corone ----------
m2 = {
    'id': 'c5m2', 'title': 'Three Crowns', 'kind': 'conquista', 'place': 'Vistula', 'image': 'front-1',
    'briefing': [
        'INTERCEPT: ...the Throne, the Houses and the Council meet in Warsaw. For the first time, one table.',
        'COMMAND: They are afraid of the Signal more than of each other. And more of us than of the Signal.',
        'COMMAND: Take Warsaw before their pact holds.',
    ],
    'area': {'countries': ['Poland'], 'box': [14.0, 49.0, 24.2, 54.9]},
    'you': {'at': LODZ, 'land': 12, 'army': {'fanteria': 24, 'corazzati': 9, 'artiglieria': 7, 'genio': 4, 'ricognitori': 4}, 'troops': 950, 'loot': 750},
    'enemies': [
        {'kind': 'empire', 'at': WARSAW, 'land': 30, 'civ': THRONE, 'army': {'fanteria': 18, 'artiglieria': 5, 'corazzati': 4}, 'bunkers': 8, 'troops': 600},
        {'kind': 'empire', 'at': LUBLIN, 'land': 22, 'civ': HOUSES, 'army': {'fanteria': 12, 'corazzati': 5, 'artiglieria': 2}, 'bunkers': 4, 'troops': 460},
        {'kind': 'empire', 'at': BYDGOSZCZ, 'land': 22, 'civ': COUNCIL, 'army': {'fanteria': 12, 'ricognitori': 3, 'artiglieria': 3}, 'bunkers': 4, 'troops': 460},
    ],
    'level': 3, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [WARSAW], 'text': 'Take Warsaw'},
    'stars': [{'kind': 'cities', 'n': 5, 'text': 'Take 5 cities'}, {'kind': 'time', 'ms': 1200000, 'text': 'Finish within 20:00'}],
    'reward': {'metallo': 860, 'benzina': 600, 'cibo': 840},
    'script': [
        beat({'on': 'start'}, cam(WARSAW, 6), mark('war', WARSAW, 'Warsaw', 'enemy'),
             say('Three at once', 'Three powers, three colours, one table in Warsaw. They are allies on paper only: they will not cover each other. '
                 'Hold the two you are not attacking with lines, and break the Throne in Warsaw.', pose='brief'), id='s'),
        beat({'on': 'take', 'at': WARSAW}, unmark('war')),
    ],
}

# ---------- 3: il Frammento del lago bianco ----------
m3 = {
    'id': 'c5m3', 'title': 'The White Lake Fragment', 'kind': 'frammento', 'place': 'Karelia', 'image': 'front-6',
    'briefing': [
        'RADAR: Second Fall in the north. The lake froze in an hour, in August.',
        'INTERCEPT: ...the Council claims the northern Fragment. Lanterns are on the way.',
        'COMMAND: Hold the shore of the lake until the Fragment is ours.',
    ],
    'area': {'countries': ['Russia', 'Finland'], 'box': [27.0, 60.2, 37.0, 64.4]},
    'you': {'at': JOENSUU, 'land': 10, 'army': {'fanteria': 24, 'artiglieria': 7, 'genio': 5, 'ricognitori': 5, 'corazzati': 5}, 'troops': 950, 'loot': 700},
    'enemies': [{'kind': 'empire', 'at': PETROZAVODSK, 'land': 36, 'civ': COUNCIL, 'army': {'fanteria': 30, 'artiglieria': 7, 'ricognitori': 4, 'genio': 3, 'corazzati': 4}, 'troops': 760}],
    'level': 3, 'ai': {'graceMs': 0, 'offensiveFirstMs': 50000, 'offensiveEveryMs': 60000}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [LAKE], 'text': 'Reach the frozen lake'},
    'phases': [{'kind': 'hold', 'at': [LAKE], 'holdMs': 210000, 'text': 'Hold the lake shore for three and a half minutes'}],
    'stars': [{'kind': 'kills', 'n': 20, 'text': 'Destroy 20 units'}, {'kind': 'losses', 'n': 8, 'text': 'Lose at most 8 units'}],
    'reward': {'metallo': 880, 'benzina': 700, 'cibo': 840},
    'script': [
        beat({'on': 'start'}, cam(LAKE, 6), mark('lake', LAKE, 'White Lake', 'goal'),
             say('In the fog again', 'Forest and fog, and the Council in it. Scouts and a radar first; then the shore, and hold it.', pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1},
             say('The lanterns come', 'Every lantern in the north is walking towards this lake. Hold.', pose='warn')),
    ],
}

# ---------- 4: l'anello di ferro ----------
m4 = {
    'id': 'c5m4', 'title': 'The Iron Ring', 'kind': 'sacca', 'place': 'Bohemia', 'image': 'front-3',
    'briefing': [
        'INTERCEPT: ...the Houses and the Council will hold Bohemia together. Prague is the hinge.',
        'COMMAND: Their armies join at Prague. Cut the hinge and both fall apart.',
        'COMMAND: Take Prague, then Brno, and close the ring around what is left.',
    ],
    'area': {'countries': ['Czechia', 'Germany', 'Austria', 'Slovakia'], 'box': [11.6, 47.9, 19.0, 51.6]},
    'you': {'at': PLZEN, 'land': 10, 'army': {'fanteria': 26, 'corazzati': 10, 'artiglieria': 8, 'genio': 4, 'ricognitori': 4}, 'troops': 1000, 'loot': 800},
    'enemies': [
        {'kind': 'empire', 'at': PRAGUE, 'land': 26, 'civ': HOUSES, 'army': {'fanteria': 18, 'corazzati': 6, 'artiglieria': 4}, 'bunkers': 8, 'troops': 620},
        {'kind': 'empire', 'at': BRNO, 'land': 24, 'civ': COUNCIL, 'army': {'fanteria': 16, 'ricognitori': 4, 'artiglieria': 4, 'genio': 2}, 'bunkers': 6, 'troops': 560},
    ],
    'level': 3, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [PRAGUE], 'text': 'Take Prague, the hinge'},
    'phases': [{'kind': 'take', 'at': [BRNO], 'text': 'Take Brno'}],
    'stars': [{'kind': 'pocket', 'n': 4, 'text': 'Make 4 units surrender in a pocket'}, {'kind': 'time', 'ms': 1260000, 'text': 'Finish within 21:00'}],
    'reward': {'metallo': 900, 'benzina': 640, 'cibo': 880},
    'script': [
        beat({'on': 'start'}, cam(PRAGUE, 6), mark('pra', PRAGUE, 'Prague', 'enemy'),
             say('The hinge', 'Two powers holding hands at Prague. Take the city and their two armies are cut apart: then each one can be '
                 'surrounded on its own.', pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('pra'), cam(BRNO, 7), mark('brn', BRNO, 'Brno', 'enemy'),
             say('Apart', 'Prague is ours and the ring is broken in two. Brno is the Council half: take it.', pose='proud')),
        beat({'on': 'take', 'at': BRNO}, unmark('brn')),
    ],
}

# ---------- 5: sotto la montagna ----------
m5 = {
    'id': 'c5m5', 'title': 'Under the Mountain', 'kind': 'frammento', 'place': 'The Alps', 'image': 'm-lago',
    'briefing': [
        'RADAR: The Signal is coming from under our own base. It was always under the mountain.',
        'INTERCEPT: ...all three to the Gotthard. Whoever holds the mountain holds the Advent.',
        'COMMAND: We are home. Hold the pass, whatever comes.',
    ],
    'area': {'countries': ['Switzerland', 'Italy', 'Austria', 'France', 'Germany'], 'box': [5.8, 44.6, 11.8, 48.2]},
    'you': {'at': GOTT, 'land': 14, 'army': {'fanteria': 28, 'artiglieria': 9, 'genio': 6, 'corazzati': 6, 'ricognitori': 4}, 'troops': 1100, 'loot': 800},
    'enemies': [
        {'kind': 'empire', 'at': MILAN, 'land': 30, 'civ': THRONE, 'army': {'fanteria': 30, 'corazzati': 8, 'artiglieria': 6, 'genio': 2}, 'troops': 800},
        {'kind': 'empire', 'at': ZURICH, 'land': 22, 'civ': HOUSES, 'army': {'fanteria': 22, 'corazzati': 6, 'artiglieria': 4}, 'troops': 640},
    ],
    'level': 3, 'ai': {'graceMs': 0, 'offensiveFirstMs': 30000, 'offensiveEveryMs': 45000}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'hold', 'at': [GOTT], 'holdMs': 240000, 'text': 'Hold the Gotthard for four minutes'},
    'stars': [{'kind': 'keep', 'text': 'Never lose the Gotthard'}, {'kind': 'kills', 'n': 24, 'text': 'Destroy 24 units'}],
    'reward': {'metallo': 960, 'benzina': 700, 'cibo': 960},
    'script': [
        beat({'on': 'start'}, cam(GOTT, 6), mark('gott', GOTT, 'Gotthard', 'goal'),
             say('Home', 'Where it started: the first valleys you looked at on the war table. The Throne from the south, the Houses from the north. '
                 'Two fronts again, and this time nowhere to fall back to.', pose='brief'), id='s'),
    ],
}

# ---------- 6: l'Avvento ----------
m6 = {
    'id': 'c5m6', 'title': 'The Advent', 'kind': 'assedio', 'place': 'Berlin', 'image': 'front-6',
    'briefing': [
        'RADAR: The Signal stopped counting at 04:12. Every radio in Europe is hearing the same tone.',
        'INTERCEPT: ...the three powers gather in Berlin. The light is to be met there. Unsigned.',
        'COMMAND: Whatever comes down, it will find us in Berlin. Take the three seats of power.',
    ],
    'area': {'countries': ['Germany', 'Poland'], 'box': [9.0, 50.4, 17.0, 54.6]},
    'you': {'at': LEIPZIG, 'land': 12, 'army': {'fanteria': 32, 'corazzati': 12, 'artiglieria': 10, 'genio': 6, 'ricognitori': 6}, 'troops': 1300, 'loot': 1000},
    'enemies': [
        {'kind': 'empire', 'at': BERLIN, 'land': 30, 'civ': THRONE, 'army': {'fanteria': 24, 'corazzati': 6, 'artiglieria': 6, 'genio': 3}, 'bunkers': 12, 'troops': 800},
        {'kind': 'empire', 'at': FRANKFURTODER, 'land': 20, 'civ': HOUSES, 'army': {'fanteria': 14, 'corazzati': 6, 'artiglieria': 3}, 'bunkers': 5, 'troops': 560},
        {'kind': 'empire', 'at': STETTIN, 'land': 20, 'civ': COUNCIL, 'army': {'fanteria': 14, 'ricognitori': 4, 'artiglieria': 3, 'genio': 2}, 'bunkers': 5, 'troops': 560},
    ],
    'level': 3, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [BERLIN], 'text': 'Take Berlin'},
    'phases': [{'kind': 'take', 'at': [FRANKFURTODER, STETTIN], 'text': 'Take Frankfurt on the Oder and Stettin'}],
    'stars': [{'kind': 'time', 'ms': 1500000, 'text': 'Finish within 25:00'}, {'kind': 'cities', 'n': 8, 'text': 'Take 8 cities'}],
    'reward': {'metallo': 1200, 'benzina': 900, 'cibo': 1200},
    'script': [
        beat({'on': 'start'}, cam(BERLIN, 6), mark('ber', BERLIN, 'Berlin', 'enemy'),
             say('The Advent', 'All three powers, all their armies, one city. Everything you have learned since the first morning in Bern. '
                 'Take Berlin, then the other two seats, and whatever comes down will find Europe in our hands.', pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('ber'), cam([14.55, 52.9], 6), mark('fo', FRANKFURTODER, 'Frankfurt on the Oder', 'enemy'),
             mark('st', STETTIN, 'Stettin', 'enemy'),
             say('Two seats left', 'Berlin is ours. The Houses on the Oder, the Council in Stettin: finish them.', pose='warn')),
        beat({'on': 'take', 'at': FRANKFURTODER}, unmark('fo')),
        beat({'on': 'take', 'at': STETTIN}, unmark('st')),
    ],
}

write_chapter(4, 'The Signal no longer counts. It calls. Fragments are falling across Europe, and all three powers want them.',
              [m1, m2, m3, m4, m5, m6])
