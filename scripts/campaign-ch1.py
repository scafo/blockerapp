# Capitolo I della campagna (Nico, 3 dicembre 2026: "deve essere praticamente un tutorial del gioco con anche della lore"):
# una logica alla volta, ciò che non è ancora spiegato non c'è (nemici fermi, interfaccia nascosta). Scrive le missioni del
# capitolo in src/data/campaign.json. Uso: python3 scripts/campaign-ch1.py
import json, pathlib

P = pathlib.Path(__file__).resolve().parent.parent / 'src/data/campaign.json'

# centri delle province vere (le province svizzere sono 25: Friburgo e Berna cadevano nella stessa)
BERN, THUN, FRIB, SOLO = [7.28, 46.92], [7.71, 46.79], [6.69, 46.86], [7.23, 47.24]
LUC, ZUR, GOTT, COMO, MILAN = [8.36, 47.05], [8.62, 47.49], [8.46, 46.54], [8.89, 45.77], [9.19, 45.46]
INNS, BRENNER, BOLZ, TRENTO, VERONA = [11.39, 47.27], [11.47, 46.79], [11.09, 46.47], [11.12, 46.07], [10.99, 45.44]
SWISS = {'countries': ['Switzerland', 'Liechtenstein']}
ALL_LOCKS = ['economy', 'build', 'lines', 'extract', 'units', 'orders', 'group', 'pause', 'speed', 'map']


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
    return coach('note', text, touch)


cam = lambda at, zoom=None, high=False: {'a': 'camera', 'at': at, **({'zoom': zoom} if zoom else {}), **({'high': True} if high else {})}
mark = lambda i, at, text, tone='goal': {'a': 'mark', 'id': i, 'at': at, 'text': text, 'tone': tone}
unmark = lambda i: {'a': 'unmark', 'id': i}
arrow = lambda i, a, b, tone='goal': {'a': 'arrow', 'id': i, 'from': a, 'to': b, 'tone': tone}
unarrow = lambda i: {'a': 'unarrow', 'id': i}
unlock = lambda *ui: {'a': 'unlock', 'ui': list(ui)}
wake = {'a': 'ai', 'on': True}
spawn = lambda side, at, army: {'a': 'spawn', 'side': side, 'at': at, 'army': army}
garrison = lambda at, **army: {'at': at, 'army': army}  # presidio: reparti fermi su un luogo (mission.garrisons)


def beat(on, *do, id=None, need=None):
    # la camera mostra qualcosa al centro: la scheda del generale va in basso per non coprirlo
    if any(a['a'] == 'camera' for a in do):
        for a in do:
            if a['a'] == 'say': a['low'] = True
    b = {'on': on, 'do': list(do)}
    if id: b['id'] = id
    if need: b['need'] = need
    return b


ZOOM_OUT = 7  # tutta la Svizzera in vista (misurato nel browser, 3 dicembre 2026)

# ---------- 1: guardare ----------
m1 = {
    'id': 'c1m1', 'title': 'First Light', 'kind': 'conquista', 'place': 'Swiss plateau', 'image': 'home-valle',
    'briefing': [
        'COMMAND: The base under the mountain is awake. The valleys around it have had no master since the Fall.',
        'COMMAND: Three infantry companies wait in Bern. Before they march, you learn to read the war table.',
        'RADIO: Nothing moves on the plateau yet. Use the quiet.',
    ],
    'area': SWISS, 'you': {'at': BERN, 'land': 1, 'army': {'fanteria': 3}, 'troops': 60},
    'enemies': [{'kind': 'bot', 'at': [6.14, 46.2], 'land': 1}],
    'level': 0, 'timeMs': 0, 'calm': True, 'lock': ALL_LOCKS, 'noDeploy': True, 'noCut': True,
    'goal': {'kind': 'reach', 'at': [THUN], 'text': 'Move a unit to the Thun depot'},
    'phases': [{'kind': 'take', 'at': [FRIB, SOLO], 'text': 'Take Fribourg and Solothurn, one unit each'}],
    'stars': [{'kind': 'time', 'ms': 360000, 'text': 'Finish within 6:00'}, {'kind': 'keep', 'text': 'Never lose Bern'}],
    'reward': {'metallo': 120, 'benzina': 60, 'cibo': 120},
    'script': [
        beat({'on': 'start'}, cam([8.2, 46.8], 4), mark('bern', BERN, 'Bern, your capital', 'info'),
             say('The war table', 'This is the war table: Switzerland, the first piece of Europe we take back. Every patch is a province. '
                 'The blue one around Bern is yours. Before any order, learn to look: come closer to Bern.', pose='brief'),
             note('ROLL THE WHEEL UP OVER BERN TO ZOOM IN', 'SPREAD TWO FINGERS OVER BERN TO ZOOM IN'), id='look'),
        beat({'on': 'zoom', 'min': 16}, unmark('bern'), cam(BERN, 32, True),
             say('Your units', 'This close, the pile in Bern opens. Every box is one unit. The sign inside tells its kind: the crossed box '
                 'is infantry. From far away your units close into one pile, so the map stays readable.'),
             note('NOW ZOOM OUT UNTIL YOU SEE ALL OF SWITZERLAND', 'PINCH TWO FINGERS UNTIL YOU SEE ALL OF SWITZERLAND'), id='zin', need='look'),
        beat({'on': 'zoom', 'max': ZOOM_OUT},
             say('The theatre', 'From up here you see the theatre of this mission. Grey land outside it cannot be taken today. '
                 'Zoom out to plan, zoom in to fight. Now move the map.',
                 'From up here you see the theatre of this mission. Grey land outside it cannot be taken today. '
                 'Zoom out to plan, zoom in to fight. Now move the map.'),
             note('HOLD THE RIGHT MOUSE BUTTON AND DRAG, OR HOLD W A S D', 'DRAG THE MAP WITH ONE FINGER'), id='zout', need='zin'),
        beat({'on': 'pan', 'px': 300}, cam(BERN, 10), mark('thun', THUN, 'Thun depot'), arrow('a0', BERN, THUN),
             say('Your first order', 'An old supply depot waits at Thun. Click one of your units in Bern to select it, then click the depot: '
                 'it finds the road and marches there on its own.',
                 'An old supply depot waits at Thun. Tap one of your units in Bern to select it, then tap the depot: '
                 'it finds the road and marches there on its own.', pose='brief'),
             coach('move', at=THUN), id='go', need='zout'),
        beat({'on': 'cmd', 'k': 'move'}, unarrow('a0'),
             note('THE DASHED LINE IS ITS ROAD: FREE LAND IT ENTERS BECOMES YOURS', 'THE DASHED LINE IS ITS ROAD: FREE LAND IT ENTERS BECOMES YOURS'),
             need='go'),
        beat({'on': 'phase', 'n': 1}, unmark('thun'), cam([7.4, 47.0], 8), mark('frib', FRIB, 'Fribourg'), mark('solo', SOLO, 'Solothurn'),
             arrow('a1', BERN, FRIB), arrow('a2', BERN, SOLO),
             say('Two roads', 'Thun is ours. Now two villages at once: Fribourg in the west, Solothurn in the north. One unit each. '
                 'Select a unit, send it, then select the next one: units are faster when they split the work.',
                 'Thun is ours. Now two villages at once: Fribourg in the west, Solothurn in the north. One unit each. '
                 'Tap a unit, send it, then tap the next one: units are faster when they split the work.'),
             note('SEND ONE UNIT TO EACH VILLAGE', 'SEND ONE UNIT TO EACH VILLAGE')),
        beat({'on': 'take', 'at': FRIB}, unmark('frib'), unarrow('a1')),
        beat({'on': 'take', 'at': SOLO}, unmark('solo'), unarrow('a2')),
    ],
}

# ---------- 2: prendere terra ----------
m2 = {
    'id': 'c1m2', 'title': 'The Plateau', 'kind': 'conquista', 'place': 'Swiss plateau', 'image': 'front-1',
    'briefing': [
        'COMMAND: The plateau between Bern and the lakes is empty. Empty land is not free land: holding it costs men.',
        'COMMAND: Every province you take is paid from the army pool. Learn the price before you learn to fight.',
        'RADIO: Farms around Aarau still have grain in the barns.',
    ],
    'area': SWISS, 'you': {'at': BERN, 'land': 3, 'army': {'fanteria': 4}, 'troops': 30},
    'enemies': [{'kind': 'bot', 'at': [6.14, 46.2], 'land': 1}],
    'level': 0, 'timeMs': 0, 'calm': True, 'lock': ALL_LOCKS, 'noDeploy': True, 'noCut': True,
    'goal': {'kind': 'provinces', 'n': 10, 'text': 'Hold 10 provinces'},
    'stars': [{'kind': 'time', 'ms': 300000, 'text': 'Finish within 5:00'}, {'kind': 'cities', 'n': 1, 'text': 'Take a city'}],
    'reward': {'metallo': 140, 'benzina': 60, 'cibo': 160},
    'script': [
        beat({'on': 'start'}, cam(BERN, 9), mark('army', BERN, 'Bern', 'info'),
             say('The army pool', 'Look at ARMY, top left. That number is your manpower: it grows every second from the land you hold. '
                 'When a unit takes a province it spends manpower equal to the province defence. No manpower, no new land.', pose='brief'),
             note('TAKE PROVINCES AROUND BERN', 'TAKE PROVINCES AROUND BERN'), id='s'),
        beat({'on': 'provinces', 'n': 5}, unmark('army'),
             say('Price of land', 'Click any province to see its card: "defence" is what your units must beat. Mountains and hills '
                 'defend better; open plains fall fast. Big cities defend the most, and pay back the most.',
                 'Tap any province to see its card: "defence" is what your units must beat. Mountains and hills '
                 'defend better; open plains fall fast. Big cities defend the most, and pay back the most.'), need='s'),
        beat({'on': 'provinces', 'n': 7},
             say('More land, more men', 'See ARMY grow faster now? More provinces, more manpower every second. Wide land feeds a big army.'),
             need='s'),
    ],
}

# ---------- 3: il primo scontro ----------
m3 = {
    'id': 'c1m3', 'title': 'The Lake Militia', 'kind': 'conquista', 'place': 'Lake Lucerne', 'image': 'm-lago',
    'briefing': [
        'INTERCEPT: Lucerne militia, to all posts: strangers on the plateau. Hold the lake road.',
        'COMMAND: Armed men, few and badly led. Your first real fight. Read it before you send anyone.',
        'COMMAND: Lucerne is the door to the Gotthard. We need it.',
    ],
    'area': SWISS, 'you': {'at': BERN, 'land': 8, 'army': {'fanteria': 5}, 'troops': 180},
    'enemies': [{'kind': 'bot', 'at': LUC, 'land': 4, 'name': 'Lucerne militia'},
                {'kind': 'bot', 'at': ZUR, 'land': 3, 'name': 'Zurich militia'}],
    'garrisons': [garrison(LUC, fanteria=3)], 'noRaise': True,
    'level': 0, 'ai': {'graceMs': 0}, 'timeMs': 0, 'calm': True,
    'lock': ['economy', 'build', 'lines', 'extract', 'units', 'orders', 'group', 'speed', 'map', 'pause'], 'noDeploy': True, 'noCut': True,
    'goal': {'kind': 'take', 'at': [LUC], 'text': 'Take Lucerne'},
    'phases': [{'kind': 'hold', 'at': [LUC], 'holdMs': 40000, 'text': 'Hold Lucerne against the Zurich militia'}],
    'stars': [{'kind': 'losses', 'n': 1, 'text': 'Lose at most 1 unit'}, {'kind': 'kills', 'n': 5, 'text': 'Destroy 5 units'}],
    'reward': {'metallo': 160, 'benzina': 60, 'cibo': 160},
    'script': [
        beat({'on': 'start'}, cam(LUC, 10), mark('luc', LUC, 'Lucerne', 'enemy'),
             say('Militia', 'Those boxes at Lucerne are militia units. Zoom in on one and click it: its card shows health and attack. '
                 'Militia hold their land and fight back, but they do not attack first.',
                 'Those boxes at Lucerne are militia units. Zoom in on one and tap it: its card shows health and attack. '
                 'Militia hold their land and fight back, but they do not attack first.', pose='brief'),
             unlock('pause'),
             coach('pause', 'TIME STOPS, ORDERS DO NOT: SEND YOUR UNITS AT LUCERNE'), id='s'),
        beat({'on': 'battle'},
             say('How a battle works', 'Units in contact trade blows every moment. Health bars drop; at zero the unit is gone. '
                 'Attack more units at once and they share the damage. The defender is stronger on hills and in towns: '
                 'bring more men than they have.'), need='s'),
        beat({'on': 'kills', 'n': 1},
             say('One down', 'A militia unit is broken. Damaged units heal slowly on your own land: pull back a hurt unit before it dies.'), need='s'),
        beat({'on': 'phase', 'n': 1}, unmark('luc'), wake,
             {'a': 'spawn', 'side': 0, 'at': BERN, 'army': {'fanteria': 2}},
             {'a': 'spawn', 'side': 2, 'at': ZUR, 'army': {'fanteria': 3}}, cam([8.45, 47.2], 9),
             arrow('z', ZUR, LUC, 'enemy'),
             say('They answer', 'Lucerne is ours, and Zurich heard it. Three militia units are coming down the lake road. '
                 'Two fresh companies are leaving Bern to help. Keep your units inside Lucerne and hold for 40 seconds: '
                 'defending in a town is easier than attacking one.', pose='warn'),
             note('HOLD LUCERNE', 'HOLD LUCERNE')),
        beat({'on': 'contact'}, unarrow('z'), need='s'),
    ],
}

# ---------- 4: chiamare truppe ----------
m4 = {
    'id': 'c1m4', 'title': 'Call to Arms', 'kind': 'conquista', 'place': 'Zurich', 'image': 'front-3',
    'briefing': [
        'COMMAND: Zurich still has walls and a garrison. Five companies will not be enough.',
        'COMMAND: From today Bern can raise new units. Every unit costs manpower and supplies. Spend them well.',
        'RADIO: The Zurich garrison has dug in behind a bunker on the Limmat.',
    ],
    'area': SWISS, 'you': {'at': BERN, 'land': 10, 'army': {'fanteria': 3, 'artiglieria': 1}, 'troops': 260, 'loot': 80},
    'enemies': [{'kind': 'bot', 'at': ZUR, 'land': 5, 'army': {'fanteria': 2}, 'bunkers': 1, 'name': 'Zurich garrison'}],
    'garrisons': [garrison(ZUR, fanteria=4, artiglieria=1)], 'noRaise': True,
    'level': 0, 'ai': {'graceMs': 0}, 'timeMs': 0, 'calm': True,
    'lock': ['economy', 'build', 'lines', 'extract', 'orders', 'group', 'speed', 'map'], 'noCut': True,
    'goal': {'kind': 'provinces', 'n': 14, 'text': 'Hold 14 provinces'},
    'phases': [{'kind': 'take', 'at': [ZUR], 'text': 'Take Zurich'}],
    'stars': [{'kind': 'time', 'ms': 480000, 'text': 'Finish within 8:00'}, {'kind': 'losses', 'n': 2, 'text': 'Lose at most 2 units'}],
    'reward': {'metallo': 200, 'benzina': 80, 'cibo': 200},
    'script': [
        beat({'on': 'start'}, cam(BERN, 10), unlock('units'),
             say('Raise units', 'Bottom left: your unit cards. Infantry costs 60 manpower and 6 food. Pick the card, then click Bern: '
                 'the unit appears there. New units are only raised in your own cities.',
                 'Bottom left: your unit cards. Infantry costs 60 manpower and 6 food. Tap the card, then tap Bern: '
                 'the unit appears there. New units are only raised in your own cities.', pose='brief'),
             coach('deploy', at=BERN), id='s'),
        beat({'on': 'units', 'n': 6},
             say('Artillery', 'The second card is artillery, like the gun already in Bern: 70 manpower and 8 metal. It is fragile, but it fires from four tiles away. '
                 'Keep it behind your infantry and let it break the defence before your men go in. '
                 'Units in the same place form a stack: zoom in until the stack opens, then click the artillery to order it alone.',
                 'The second card is artillery, like the gun already in Bern: 70 manpower and 8 metal. It is fragile, but it fires from four tiles away. '
                 'Keep it behind your infantry and let it break the defence before your men go in. '
                 'Units in the same place form a stack: pinch to zoom in until the stack opens, then tap the artillery to order it alone.'), need='s'),
        beat({'on': 'phase', 'n': 1}, cam(ZUR, 10), mark('zur', ZUR, 'Zurich', 'enemy'), wake,
             say('The garrison', 'Zurich sits behind a bunker: a fortified province defends far better than open land. '
                 'Artillery first, from range. When their health is low, send the infantry.', pose='warn'),
             note('BREAK THE BUNKER WITH ARTILLERY, THEN TAKE ZURICH', 'BREAK THE BUNKER WITH ARTILLERY, THEN TAKE ZURICH'), need='s'),
        beat({'on': 'take', 'at': ZUR}, unmark('zur')),
    ],
}

# ---------- 5: gruppi e linee ----------
m5 = {
    'id': 'c1m5', 'title': 'Hold the Pass', 'kind': 'difesa', 'place': 'Gotthard pass', 'image': 'front-2',
    'briefing': [
        'INTERCEPT: Grey Throne, Milan command: the Gotthard road is open. Take it before winter.',
        'COMMAND: An empire, not a militia. They attack in waves and they do not stop.',
        'COMMAND: Hold the pass. Move your units together, not one by one.',
    ],
    'area': {'countries': ['Switzerland', 'Italy'], 'box': [6.5, 44.76, 11.0, 47.74]},
    'you': {'at': GOTT, 'land': 10, 'army': {'fanteria': 6, 'artiglieria': 2}, 'troops': 260, 'loot': 100},
    'enemies': [{'kind': 'empire', 'at': MILAN, 'land': 18, 'army': {'fanteria': 8, 'artiglieria': 2}, 'troops': 240}],
    'garrisons': [garrison(COMO, fanteria=4, artiglieria=1)],
    'level': 1, 'ai': {'graceMs': 0, 'offensiveFirstMs': 20000, 'offensiveEveryMs': 50000, 'aiGrowthMult': 0.5}, 'timeMs': 0, 'calm': True,
    'lock': ['economy', 'build', 'lines', 'extract', 'orders', 'group', 'map'],
    'goal': {'kind': 'kills', 'n': 4, 'text': 'Break the first wave: destroy 4 units'},
    'phases': [{'kind': 'hold', 'at': [GOTT], 'holdMs': 90000, 'text': 'Hold the Gotthard for 90 seconds'},
               {'kind': 'take', 'at': [COMO], 'text': 'Counterattack: take Como'}],
    'stars': [{'kind': 'losses', 'n': 3, 'text': 'Lose at most 3 units'}, {'kind': 'kills', 'n': 8, 'text': 'Destroy 8 units'}],
    'reward': {'metallo': 240, 'benzina': 90, 'cibo': 180},
    'noCut': True,
    'script': [
        beat({'on': 'start'}, cam(GOTT, 9), mark('gott', GOTT, 'Gotthard'),
             say('All together', 'One unit at a time is too slow for an empire. Hold the left mouse button on empty ground and drag a box '
                 'around your units: they are selected together and every order goes to all of them.',
                 'One unit at a time is too slow for an empire. Tap one unit, then hold your finger on each of the others: '
                 'they join the group and every order goes to all of them.', pose='brief'),
             note('SELECT ALL YOUR UNITS AT ONCE', 'TAP ONE UNIT, THEN HOLD ON EACH OF THE OTHERS'), id='s'),
        beat({'on': 'selected', 'n': 5}, unlock('orders', 'group'),
             say('Draw a line', 'With the group selected, three orders appear above its card. Press LINE, then drag across the map: '
                 'the units spread along the line and hold it on their own. Draw it across the valley south of the pass.',
                 'With the group selected, three orders appear above its card. Tap LINE, then drag your finger across the map: '
                 'the units spread along the line and hold it on their own. Draw it across the valley south of the pass.'),
             coach('line'), id='sel', need='s'),
        # LINEA manda l'ordine 'hold'
        beat({'on': 'cmd', 'k': 'hold'}, wake, cam([8.7, 46.2], 8), arrow('w', COMO, GOTT, 'enemy'),
             say('Here they come', 'The Grey Throne attacks in waves: a warning, then a push along the whole front. Keep the line, '
                 'keep artillery behind it, and pause when the wave hits.', pose='warn'), need='sel'),
        beat({'on': 'contact'}, unarrow('w'), need='sel'),
        beat({'on': 'time', 'ms': 60000}, wake),  # chi non traccia la linea non aspetta per sempre
        beat({'on': 'phase', 'n': 1}, spawn(1, MILAN, {'fanteria': 6, 'artiglieria': 2}),
             say('More are coming', 'The first wave broke. The Throne will push again: keep the line on the Gotthard for 90 seconds. '
                 'Losses can be replaced: raise new units in your cities with the cards bottom left.', pose='warn')),
        beat({'on': 'phase', 'n': 2}, unmark('gott'), mark('como', COMO, 'Como', 'enemy'), cam(COMO, 8),
             say('Counterattack', 'They are spent. Go down the valley and take Como: a garrison holds the town, with a gun behind it. '
                 'Select the whole group and click the town.',
                 'They are spent. Go down the valley and take Como: a garrison holds the town, with a gun behind it. '
                 'Select the whole group and tap the town.', pose='proud')),
    ],
}

# ---------- 6: montagne e rifornimenti ----------
m6 = {
    'id': 'c1m6', 'title': 'The Brenner Line', 'kind': 'sfondamento', 'place': 'Brenner pass', 'image': 'intro-colonna',
    'briefing': [
        'COMMAND: Beyond Innsbruck the Brenner road climbs into the high Alps. The Throne holds the far side.',
        'COMMAND: In the mountains the land fights too. And every unit needs a road back home.',
        'INTERCEPT: Verona to Bolzano: hold the passes, let the cold do the rest.',
    ],
    'area': {'countries': ['Austria', 'Italy'], 'box': [9.4, 45.0, 13.7, 47.6]},
    'you': {'at': INNS, 'land': 6, 'army': {'fanteria': 8, 'artiglieria': 3}, 'troops': 360, 'loot': 140},
    'enemies': [{'kind': 'empire', 'at': VERONA, 'land': 30, 'army': {'fanteria': 5}, 'bunkers': 6, 'troops': 200}],
    'garrisons': [garrison(BOLZ, fanteria=4, artiglieria=1), garrison(TRENTO, fanteria=5, artiglieria=2), garrison(VERONA, fanteria=8, artiglieria=2)],
    'level': 1, 'ai': {'graceMs': 0, 'aiGrowthMult': 0.5}, 'timeMs': 0, 'calm': True,
    'lock': ['economy', 'build', 'extract', 'map'],
    'goal': {'kind': 'take', 'at': [BOLZ], 'text': 'Break the line at Bolzano'},
    'phases': [{'kind': 'take', 'at': [TRENTO], 'text': 'Push through: take Trento'},
               {'kind': 'take', 'at': [VERONA], 'text': 'End it: take Verona'}],
    'stars': [{'kind': 'time', 'ms': 600000, 'text': 'Finish within 10:00'}, {'kind': 'cities', 'n': 3, 'text': 'Take 3 cities'}],
    'reward': {'metallo': 300, 'benzina': 140, 'cibo': 220},
    'script': [
        beat({'on': 'start'}, cam(BRENNER, 9), mark('bren', BRENNER, 'Brenner pass', 'info'),
             say('The land fights', 'Mountains defend almost twice as well as plains, and units cross them at half speed. '
                 'Hills are in between. Click a province to see its terrain. Attack along the valleys, not over the peaks.',
                 'Mountains defend almost twice as well as plains, and units cross them at half speed. '
                 'Hills are in between. Tap a province to see its terrain. Attack along the valleys, not over the peaks.', pose='brief'),
             id='s'),
        beat({'on': 'after', 'beat': 's', 'ms': 1500}, unlock('lines', 'map'),
             say('Supply', 'Every unit needs a road back to your land. Open MAP and pick Logistics (or press L): green land has full supply, yellow is falling, red is cut off. '
                 'A unit without supply heals no more and hits softer; cut off and surrounded, it surrenders. Theirs too.',
                 'Every unit needs a road back to your land. Open MAP and pick Logistics: green land has full supply, yellow is falling, red is cut off. '
                 'A unit without supply heals no more and hits softer; cut off and surrounded, it surrenders. Theirs too.'),
             note('OPEN MAP, THEN LOGISTICS, TO SEE YOUR SUPPLY', 'OPEN MAP, THEN LOGISTICS, TO SEE YOUR SUPPLY'), wake, need='s'),
        beat({'on': 'contact'}, unmark('bren'), mark('bolz', BOLZ, 'Bolzano', 'enemy'),
             say('Their line', 'Bunkers hold every pass. Do not throw infantry at them: artillery from range, then the assault. '
                 'If you get round a bunker, its men lose their road home.', pose='warn'), need='s'),
        beat({'on': 'phase', 'n': 1}, unmark('bolz'), mark('tren', TRENTO, 'Trento', 'enemy'), cam(TRENTO, 8),
             spawn(1, VERONA, {'fanteria': 6, 'artiglieria': 2}), arrow('v', VERONA, BOLZ, 'enemy'),
             say('Down the valley', 'Bolzano is ours and the valley opens south. Verona is sending a column up to take it back: '
                 'break it on ground you hold, then push to Trento. Keep your road behind you: '
                 'an army that runs ahead of its supply breaks on its own.', pose='warn')),
        beat({'on': 'phase', 'n': 2}, unmark('tren'), unarrow('v'), mark('ver', VERONA, 'Verona', 'enemy'), cam(VERONA, 8),
             say('The headquarters', 'Trento has fallen. Verona is the Throne headquarters for the whole Alpine front, and its last garrison '
                 'is inside. Raise fresh units, bring the guns up, and end this.', pose='proud')),
        beat({'on': 'take', 'at': VERONA}, unmark('ver')),
    ],
}

d = json.loads(P.read_text())
ch = d['chapters'][0]
ch['intro'] = 'The base under the mountain is awake again. Switzerland first: learn the war table, then take back the Alps.'
for m in (m5, m6): m['noRaise'] = True  # forze scritte: i nemici non arruolano reparti nuovi (vedi campaign_lib.write_chapter)
ch['missions'] = [m1, m2, m3, m4, m5, m6]
P.write_text(json.dumps(d, indent=2, ensure_ascii=False) + '\n')
print('chapter I:', [m['id'] for m in ch['missions']])
