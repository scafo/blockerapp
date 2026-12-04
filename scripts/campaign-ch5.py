# Capitolo V della campagna, The Advent (piano approvato il 3 dicembre 2026: tutta l'Europa, le tre potenze insieme, i
# Frammenti, tutto quello che si è imparato; battaglie enormi). Niente meccaniche nuove: teatri grandi quanto intere nazioni,
# due o tre potenze per missione, 40-60 reparti per parte. Uso: python3 scripts/campaign-ch5.py
from campaign_lib import say, coach, note, cam, mark, unmark, arrow, unarrow, unlock, spawn, garrison, wave, wake, beat, write_chapter

THRONE, HOUSES, COUNCIL = 'imperium', 'aristocrazia', 'cabal'
PINSK, MARSH, GOMEL, ROVNO = [26.1, 52.1], [27.4, 51.6], [30.98, 52.43], [26.25, 50.62]
LODZ, WARSAW, LUBLIN, BYDGOSZCZ = [19.46, 51.76], [21.01, 52.23], [22.57, 51.25], [18.0, 53.12]
JOENSUU, LAKE, PETROZAVODSK = [29.76, 62.6], [32.6, 62.4], [34.35, 61.79]
PLZEN, PRAGUE, BRNO, DRESDEN = [13.38, 49.75], [14.42, 50.08], [16.6, 49.2], [13.74, 51.05]
GOTT, MILAN, ZURICH = [8.46, 46.54], [9.19, 45.46], [8.62, 47.49]
LEIPZIG, BERLIN, FRANKFURTODER, STETTIN = [12.37, 51.34], [13.4, 52.52], [14.55, 52.35], [14.55, 53.43]
MOZYR, RADOM, FOREST, MEDVEZH, JIHLAVA, WITTENBERG = [29.25, 52.05], [21.15, 51.4], [31.5, 62.3], [33.5, 62.0], [15.59, 49.4], [12.65, 51.87]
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
    'you': {'at': PINSK, 'land': 10, 'army': {'fanteria': 24, 'corazzati': 8, 'artiglieria': 7, 'genio': 4, 'ricognitori': 4}, 'troops': 950, 'loot': 700},
    'enemies': [
        {'kind': 'empire', 'at': GOMEL, 'land': 40, 'civ': THRONE, 'army': {'fanteria': 6, 'ricognitori': 3}, 'troops': 400},
        {'kind': 'bot', 'at': ROVNO, 'land': 8, 'army': {'fanteria': 4}, 'name': 'Marsh bands'},
    ],
    'garrisons': [garrison(MARSH, 1, fanteria=8, ricognitori=3)],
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
        beat({'on': 'phase', 'n': 1}, unarrow('t'), spawn(1, MOZYR, {'fanteria': 15, 'corazzati': 6, 'artiglieria': 4}), arrow('w0', MOZYR, MARSH, 'enemy'),
             say('Hold', 'The site is ours: their scouts got here first, but not their army. That is coming now, and it will come three times. '
                 'Three minutes. Lines, bunkers, reserves.', pose='warn'), id='p1'),
        beat({'on': 'after', 'beat': 'p1', 'ms': 25000}, unarrow('w0')),
        *wave({'on': 'after', 'beat': 'p1', 'ms': 60000}, 1, MOZYR, MARSH, {'fanteria': 13, 'corazzati': 8, 'artiglieria': 3}, 'Second wave', 'Throne armour on the Mozyr road', 'w2'),
        *wave({'on': 'after', 'beat': 'p1', 'ms': 120000}, 1, MOZYR, MARSH, {'corazzati': 10, 'fanteria': 13, 'artiglieria': 5}, 'Third wave', 'Everything the Throne has left in the marsh', 'w3'),
    ],
}

# ---------- 2: tre corone ----------
m2 = {
    'id': 'c5m2', 'title': 'Three Crowns', 'kind': 'conquista', 'place': 'Vistula', 'image': 'm-tre-corone',
    'briefing': [
        'INTERCEPT: ...the Throne, the Houses and the Council meet in Warsaw. For the first time, one table.',
        'COMMAND: They are afraid of the Signal more than of each other. And more of us than of the Signal.',
        'COMMAND: Take Warsaw before their pact holds.',
    ],
    'area': {'countries': ['Poland'], 'box': [14.0, 49.0, 24.2, 54.9]},
    'you': {'at': LODZ, 'land': 12, 'army': {'fanteria': 26, 'corazzati': 10, 'artiglieria': 8, 'genio': 4, 'ricognitori': 4}, 'troops': 1000, 'loot': 750},
    'enemies': [
        {'kind': 'empire', 'at': WARSAW, 'land': 30, 'civ': THRONE, 'army': {'fanteria': 6, 'corazzati': 2}, 'bunkers': 8, 'troops': 400},
        {'kind': 'empire', 'at': LUBLIN, 'land': 22, 'civ': HOUSES, 'army': {'fanteria': 6, 'corazzati': 3}, 'bunkers': 4, 'troops': 300},
        {'kind': 'empire', 'at': BYDGOSZCZ, 'land': 22, 'civ': COUNCIL, 'army': {'fanteria': 6, 'ricognitori': 3}, 'bunkers': 4, 'troops': 300},
    ],
    'garrisons': [garrison(RADOM, fanteria=6, artiglieria=2), garrison(WARSAW, fanteria=14, artiglieria=5, corazzati=4, genio=2),
                  garrison(LUBLIN, fanteria=8, artiglieria=3, corazzati=2)],
    'level': 3, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [WARSAW], 'text': 'Take Warsaw'},
    'phases': [{'kind': 'hold', 'at': [WARSAW], 'holdMs': 75000, 'text': 'Hold Warsaw against the other two crowns'},
               {'kind': 'take', 'at': [LUBLIN], 'text': 'Take Lublin, seat of the Houses in the east'}],
    'stars': [{'kind': 'cities', 'n': 5, 'text': 'Take 5 cities'}, {'kind': 'time', 'ms': 1200000, 'text': 'Finish within 20:00'}],
    'reward': {'metallo': 860, 'benzina': 600, 'cibo': 840},
    'script': [
        beat({'on': 'start'}, cam(WARSAW, 6), mark('war', WARSAW, 'Warsaw', 'enemy'),
             say('Three at once', 'Three powers, three colours, one table in Warsaw. They are allies on paper only: they will not cover each other. '
                 'Hold the two you are not attacking with lines, and break the Throne in Warsaw.', pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('war'), spawn(2, LUBLIN, {'fanteria': 8, 'corazzati': 5, 'artiglieria': 2}), spawn(3, BYDGOSZCZ, {'fanteria': 8, 'ricognitori': 4, 'artiglieria': 2}),
             cam(WARSAW, 6), arrow('h', LUBLIN, WARSAW, 'enemy'), arrow('c', BYDGOSZCZ, WARSAW, 'enemy'),
             say('Now they are allies', 'Warsaw is ours and the table is broken. That did what no treaty could: the Houses from Lublin and the Council '
                 'from Bydgoszcz are both marching on the city. Two directions, one garrison: split it and hold.', pose='warn'), id='p1'),
        beat({'on': 'after', 'beat': 'p1', 'ms': 30000}, unarrow('h'), unarrow('c')),
        beat({'on': 'phase', 'n': 2}, cam(LUBLIN, 7), mark('lub', LUBLIN, 'Lublin', 'enemy'),
             say('One crown at a time', 'Both attacks broke on Warsaw. The Council is far away in the north; the Houses are close. Go south-east and take Lublin '
                 'before they find a new army.', pose='proud')),
        beat({'on': 'take', 'at': LUBLIN}, unmark('lub')),
    ],
}

# ---------- 3: il Frammento del lago bianco ----------
m3 = {
    'id': 'c5m3', 'title': 'The White Lake Fragment', 'kind': 'frammento', 'place': 'Karelia', 'image': 'm-lago-bianco',
    'briefing': [
        'RADAR: Second Fall in the north. The lake froze in an hour, in August.',
        'INTERCEPT: ...the Council claims the northern Fragment. Lanterns are on the way.',
        'COMMAND: Hold the shore of the lake until the Fragment is ours.',
    ],
    'area': {'countries': ['Russia', 'Finland'], 'box': [27.0, 60.2, 37.0, 64.4]},
    'you': {'at': JOENSUU, 'land': 10, 'army': {'fanteria': 26, 'artiglieria': 8, 'genio': 5, 'ricognitori': 5, 'corazzati': 5}, 'troops': 1000, 'loot': 700},
    'enemies': [{'kind': 'empire', 'at': PETROZAVODSK, 'land': 36, 'civ': COUNCIL, 'army': {'fanteria': 6, 'ricognitori': 4}, 'troops': 400}],
    # un presidio nascosto nella foresta a metà strada (la nebbia: va trovato coi ricognitori) e uno leggero sul lago
    'garrisons': [garrison(FOREST, 1, fanteria=7, artiglieria=3, genio=2), garrison(LAKE, 1, fanteria=6, ricognitori=3)],
    'level': 3, 'ai': {'graceMs': 0, 'offensiveFirstMs': 50000, 'offensiveEveryMs': 60000}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [LAKE], 'text': 'Reach the frozen lake'},
    'phases': [{'kind': 'hold', 'at': [LAKE], 'holdMs': 210000, 'text': 'Hold the lake shore for three and a half minutes'}],
    'stars': [{'kind': 'kills', 'n': 20, 'text': 'Destroy 20 units'}, {'kind': 'losses', 'n': 8, 'text': 'Lose at most 8 units'}],
    'reward': {'metallo': 880, 'benzina': 700, 'cibo': 840},
    'script': [
        beat({'on': 'start'}, cam(LAKE, 6), mark('lake', LAKE, 'White Lake', 'goal'),
             say('In the fog again', 'Forest and fog, and the Council in it. Scouts and a radar first; then the shore, and hold it.', pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, spawn(1, MEDVEZH, {'fanteria': 12, 'corazzati': 4, 'ricognitori': 3}), arrow('w0', MEDVEZH, LAKE, 'enemy'),
             say('The lanterns come', 'Every lantern in the north is walking towards this lake. Hold.', pose='warn'), id='p1'),
        beat({'on': 'after', 'beat': 'p1', 'ms': 25000}, unarrow('w0')),
        *wave({'on': 'after', 'beat': 'p1', 'ms': 70000}, 1, MEDVEZH, LAKE, {'fanteria': 10, 'artiglieria': 4, 'ricognitori': 4, 'genio': 2}, 'Second wave', 'Council infantry and guns coming through the forest', 'w2'),
        *wave({'on': 'after', 'beat': 'p1', 'ms': 140000}, 1, MEDVEZH, LAKE, {'fanteria': 10, 'corazzati': 7, 'artiglieria': 3}, 'Third wave', 'Their armour has found a road across the ice', 'w3'),
    ],
}

# ---------- 4: l'anello di ferro ----------
m4 = {
    'id': 'c5m4', 'title': 'The Iron Ring', 'kind': 'sacca', 'place': 'Bohemia', 'image': 'm-anello',
    'briefing': [
        'INTERCEPT: ...the Houses and the Council will hold Bohemia together. Prague is the hinge.',
        'COMMAND: Their armies join at Prague. Cut the hinge and both fall apart.',
        'COMMAND: Take Prague, then Brno, and close the ring around what is left.',
    ],
    'area': {'countries': ['Czechia', 'Germany', 'Austria', 'Slovakia'], 'box': [11.6, 47.9, 19.0, 51.6]},
    'you': {'at': PLZEN, 'land': 10, 'army': {'fanteria': 28, 'corazzati': 10, 'artiglieria': 9, 'genio': 4, 'ricognitori': 4}, 'troops': 1050, 'loot': 800},
    'enemies': [
        {'kind': 'empire', 'at': PRAGUE, 'land': 26, 'civ': HOUSES, 'army': {'fanteria': 6, 'corazzati': 3}, 'bunkers': 8, 'troops': 400},
        {'kind': 'empire', 'at': BRNO, 'land': 24, 'civ': COUNCIL, 'army': {'fanteria': 6, 'ricognitori': 3}, 'bunkers': 6, 'troops': 400},
    ],
    'garrisons': [garrison(PRAGUE, fanteria=15, artiglieria=5, corazzati=5, genio=2), garrison(JIHLAVA, fanteria=8, artiglieria=3, genio=2),
                  garrison(BRNO, fanteria=13, artiglieria=5, genio=2, corazzati=3)],
    'level': 3, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [PRAGUE], 'text': 'Take Prague, the hinge'},
    'phases': [{'kind': 'kills', 'n': 12, 'text': 'Both halves strike back: destroy 12 units'},
               {'kind': 'take', 'at': [JIHLAVA], 'text': 'Take Jihlava, on the road to Brno'},
               {'kind': 'take', 'at': [BRNO], 'text': 'Take Brno'}],
    'stars': [{'kind': 'pocket', 'n': 4, 'text': 'Make 4 units surrender in a pocket'}, {'kind': 'time', 'ms': 1260000, 'text': 'Finish within 21:00'}],
    'reward': {'metallo': 900, 'benzina': 640, 'cibo': 880},
    'script': [
        beat({'on': 'start'}, cam(PRAGUE, 6), mark('pra', PRAGUE, 'Prague', 'enemy'),
             say('The hinge', 'Two powers holding hands at Prague. Take the city and their two armies are cut apart: then each one can be '
                 'surrounded on its own.', pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('pra'), spawn(1, DRESDEN, {'fanteria': 10, 'corazzati': 6}), spawn(2, BRNO, {'fanteria': 10, 'ricognitori': 5, 'artiglieria': 3}),
             cam(PRAGUE, 6), arrow('h', DRESDEN, PRAGUE, 'enemy'), arrow('c', BRNO, PRAGUE, 'enemy'),
             say('Apart', 'Prague is ours and the ring is broken in two. Both halves know what that means: the Houses are coming back from Dresden, '
                 'the Council from Brno. Beat them one at a time, on ground you hold.', pose='warn'), id='p1'),
        beat({'on': 'after', 'beat': 'p1', 'ms': 30000}, unarrow('h'), unarrow('c')),
        beat({'on': 'phase', 'n': 2}, cam(JIHLAVA, 7), mark('jih', JIHLAVA, 'Jihlava', 'enemy'),
             {'a': 'banner', 'title': 'Both attacks broken', 'sub': 'Now the road to Brno: Jihlava first'}),
        beat({'on': 'phase', 'n': 3}, unmark('jih'), cam(BRNO, 7), mark('brn', BRNO, 'Brno', 'enemy'),
             say('The Council half', 'Jihlava is ours. Brno is the Council half of the ring, and it is alone now. Close round it and take it.', pose='proud')),
        beat({'on': 'take', 'at': BRNO}, unmark('brn')),
    ],
}

# ---------- 5: sotto la montagna ----------
m5 = {
    'id': 'c5m5', 'title': 'Under the Mountain', 'kind': 'frammento', 'place': 'The Alps', 'image': 'm-montagna',
    'briefing': [
        'RADAR: The Signal is coming from under our own base. It was always under the mountain.',
        'INTERCEPT: ...all three to the Gotthard. Whoever holds the mountain holds the Advent.',
        'COMMAND: We are home. Hold the pass, whatever comes.',
    ],
    'area': {'countries': ['Switzerland', 'Italy', 'Austria', 'France', 'Germany'], 'box': [5.8, 44.6, 11.8, 48.2]},
    'you': {'at': GOTT, 'land': 14, 'army': {'fanteria': 30, 'artiglieria': 10, 'genio': 6, 'corazzati': 6, 'ricognitori': 4}, 'troops': 1150, 'loot': 800},
    'enemies': [
        {'kind': 'empire', 'at': MILAN, 'land': 30, 'civ': THRONE, 'army': {'fanteria': 12, 'corazzati': 4, 'artiglieria': 3}, 'troops': 400},
        {'kind': 'empire', 'at': ZURICH, 'land': 22, 'civ': HOUSES, 'army': {'fanteria': 10, 'corazzati': 3, 'artiglieria': 2}, 'troops': 400},
    ],
    'level': 3, 'ai': {'graceMs': 0, 'offensiveFirstMs': 30000, 'offensiveEveryMs': 45000}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'hold', 'at': [GOTT], 'holdMs': 240000, 'text': 'Hold the Gotthard for four minutes'},
    'stars': [{'kind': 'keep', 'text': 'Never lose the Gotthard'}, {'kind': 'kills', 'n': 24, 'text': 'Destroy 24 units'}],
    'reward': {'metallo': 960, 'benzina': 700, 'cibo': 960},
    'script': [
        beat({'on': 'start'}, cam(GOTT, 6), mark('gott', GOTT, 'Gotthard', 'goal'),
             say('Home', 'Where it started: the first valleys you looked at on the war table. The Throne from the south, the Houses from the north. '
                 'Two fronts again, and this time nowhere to fall back to.', pose='brief'), id='s'),
        *wave({'on': 'time', 'ms': 50000}, 1, MILAN, GOTT, {'fanteria': 10, 'corazzati': 5}, 'Throne, second wave', 'More armour coming up from Milan', 'w1'),
        *wave({'on': 'time', 'ms': 90000}, 2, ZURICH, GOTT, {'fanteria': 9, 'corazzati': 4, 'artiglieria': 2}, 'Houses, second wave', 'House regiments leaving Zurich', 'w2'),
        *wave({'on': 'time', 'ms': 135000}, 1, MILAN, GOTT, {'corazzati': 8, 'fanteria': 8, 'artiglieria': 3}, 'Throne, third wave', 'Their armoured reserve is on the Gotthard road', 'w3'),
        *wave({'on': 'time', 'ms': 175000}, 2, ZURICH, GOTT, {'fanteria': 10, 'corazzati': 5}, 'Houses, third wave', 'The last House regiments are coming down the lake', 'w4'),
        beat({'on': 'time', 'ms': 205000}, spawn(1, MILAN, {'fanteria': 6, 'corazzati': 3}), spawn(2, ZURICH, {'fanteria': 6, 'corazzati': 3}),
             say('One more', 'Both of them, together, with everything that can still walk. Thirty seconds. Hold the mountain.', pose='warn')),
    ],
}

# ---------- 6: l'Avvento ----------
m6 = {
    'id': 'c5m6', 'title': 'The Advent', 'kind': 'assedio', 'place': 'Berlin', 'image': 'm-avvento',
    'briefing': [
        'RADAR: The Signal stopped counting at 04:12. Every radio in Europe is hearing the same tone.',
        'INTERCEPT: ...the three powers gather in Berlin. The light is to be met there. Unsigned.',
        'COMMAND: Whatever comes down, it will find us in Berlin. Take the three seats of power.',
    ],
    'area': {'countries': ['Germany', 'Poland'], 'box': [9.0, 50.4, 17.0, 54.6]},
    'you': {'at': LEIPZIG, 'land': 12, 'army': {'fanteria': 34, 'corazzati': 12, 'artiglieria': 11, 'genio': 6, 'ricognitori': 6}, 'troops': 1400, 'loot': 1000},
    'enemies': [
        {'kind': 'empire', 'at': BERLIN, 'land': 30, 'civ': THRONE, 'army': {'fanteria': 8, 'corazzati': 3}, 'bunkers': 12, 'troops': 500},
        {'kind': 'empire', 'at': FRANKFURTODER, 'land': 20, 'civ': HOUSES, 'army': {'fanteria': 6, 'corazzati': 3}, 'bunkers': 5, 'troops': 400},
        {'kind': 'empire', 'at': STETTIN, 'land': 20, 'civ': COUNCIL, 'army': {'fanteria': 6, 'ricognitori': 3}, 'bunkers': 5, 'troops': 400},
    ],
    'garrisons': [garrison(WITTENBERG, fanteria=10, artiglieria=4, genio=2), garrison(BERLIN, fanteria=20, artiglieria=8, corazzati=8, genio=3),
                  garrison(FRANKFURTODER, fanteria=12, artiglieria=4, corazzati=4), garrison(STETTIN, fanteria=12, artiglieria=4, genio=2, ricognitori=3)],
    'level': 3, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [WITTENBERG], 'text': 'Cross the Elbe: take Wittenberg'},
    'phases': [{'kind': 'take', 'at': [BERLIN], 'text': 'Take Berlin'},
               {'kind': 'hold', 'at': [BERLIN], 'holdMs': 60000, 'text': 'Hold Berlin against the Houses and the Council'},
               {'kind': 'take', 'at': [FRANKFURTODER, STETTIN], 'text': 'Take Frankfurt on the Oder and Stettin'}],
    'stars': [{'kind': 'time', 'ms': 1500000, 'text': 'Finish within 25:00'}, {'kind': 'cities', 'n': 8, 'text': 'Take 8 cities'}],
    'reward': {'metallo': 1200, 'benzina': 900, 'cibo': 1200},
    'script': [
        beat({'on': 'start'}, cam(BERLIN, 6), mark('wit', WITTENBERG, 'Wittenberg', 'enemy'), mark('ber', BERLIN, 'Berlin', 'enemy'),
             say('The Advent', 'All three powers, all their armies, one city. Everything you have learned since the first morning in Bern. '
                 'Over the Elbe at Wittenberg, then Berlin, then the other two seats, and whatever comes down will find Europe in our hands.', pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('wit'), {'a': 'banner', 'title': 'The Elbe is crossed', 'sub': 'Berlin is ahead. The Throne garrison is waiting behind twelve bunkers'}, id='p1'),
        *wave({'on': 'after', 'beat': 'p1', 'ms': 10000}, 1, BERLIN, WITTENBERG, {'corazzati': 8, 'fanteria': 10}, 'Throne armour', 'A column from Berlin wants the Elbe bridges back', 'w1'),
        beat({'on': 'phase', 'n': 2}, unmark('ber'), spawn(2, FRANKFURTODER, {'corazzati': 8, 'fanteria': 10}), spawn(3, STETTIN, {'fanteria': 10, 'ricognitori': 5, 'artiglieria': 3}),
             cam([14.0, 52.7], 6), arrow('h', FRANKFURTODER, BERLIN, 'enemy'), arrow('c', STETTIN, BERLIN, 'enemy'),
             say('The city is ours', 'Berlin has fallen. The Throne is finished, and the other two know they are next: the Houses from the Oder '
                 'and the Council from Stettin are both coming for the city. Hold it for 60 seconds.', pose='warn'), id='p2'),
        beat({'on': 'after', 'beat': 'p2', 'ms': 30000}, unarrow('h'), unarrow('c')),
        beat({'on': 'phase', 'n': 3}, cam([14.55, 52.9], 6), mark('fo', FRANKFURTODER, 'Frankfurt on the Oder', 'enemy'),
             mark('st', STETTIN, 'Stettin', 'enemy'),
             say('Two seats left', 'They broke on Berlin. The Houses on the Oder, the Council in Stettin: finish them.', pose='proud')),
        beat({'on': 'take', 'at': FRANKFURTODER}, unmark('fo')),
        beat({'on': 'take', 'at': STETTIN}, unmark('st')),
    ],
}

write_chapter(4, 'The Signal no longer counts. It calls. Fragments are falling across Europe, and all three powers want them.',
              [m1, m2, m3, m4, m5, m6])
