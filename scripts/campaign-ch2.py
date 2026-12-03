# Capitolo II della campagna, The Oil Road (Nico, 3 dicembre 2026: "la campagna spiega l'economia, tutte le cose"; piano
# approvato: economia, costruire, pianure e corazzati, genio contro i carri, sacche, la fortezza del Trono). Battaglie più
# grandi del Capitolo I: 15-30 reparti per parte. Uso: python3 scripts/campaign-ch2.py
from campaign_lib import say, coach, note, cam, mark, unmark, arrow, unarrow, unlock, spawn, wake, beat, write_chapter

LINZ, VIENNA, BRATISLAVA, GYOR, WELLS = [14.29, 48.31], [16.37, 48.21], [17.1, 48.15], [17.63, 47.68], [16.75, 48.5]
FEHERVAR, BUDAPEST = [18.38, 47.11], [19.04, 47.5]  # centri delle province vere (Tatabanya era già tua)
SZEGED, NOVISAD, ZRENJANIN = [20.15, 46.25], [19.84, 45.25], [20.48, 45.51]  # Subotica partiva già tua
SZOLNOK, DEBRECEN, HAJDU, BERETTYO = [20.2, 47.17], [21.63, 47.53], [21.28, 47.87], [21.92, 47.11]
PITESTI, FORTS, BUCHAREST = [24.87, 44.86], [25.89, 44.92], [26.1, 44.43]  # Gaesti partiva già tua

# ---------- 1: l'economia ----------
m1 = {
    'id': 'c2m1', 'title': 'Black Gold', 'kind': 'raid', 'place': 'Vienna basin', 'image': 'front-3',
    'briefing': [
        'COMMAND: The Alps are ours. An army that wants to go further needs bread, steel and fuel.',
        'COMMAND: Under the plain east of Vienna there is oil. The Grey Throne knows it too.',
        'RADIO: Militia hold the wells for now. The Throne is moving up from Gyor.',
    ],
    'area': {'countries': ['Austria', 'Slovakia', 'Czechia', 'Hungary'], 'box': [13.1, 46.72, 19.5, 49.78]},
    'you': {'at': LINZ, 'land': 8, 'army': {'fanteria': 8, 'artiglieria': 2}, 'troops': 320, 'loot': 150},
    'enemies': [
        {'kind': 'bot', 'at': VIENNA, 'land': 6, 'army': {'fanteria': 3}, 'bunkers': 1, 'name': 'Vienna militia'},
        {'kind': 'bot', 'at': BRATISLAVA, 'land': 5, 'army': {'fanteria': 3}, 'name': 'Danube militia'},
        {'kind': 'empire', 'at': GYOR, 'land': 14, 'army': {'fanteria': 8, 'artiglieria': 2}, 'troops': 260},
    ],
    'level': 1, 'ai': {'graceMs': 0}, 'timeMs': 0, 'calm': True, 'lock': ['build', 'extract', 'economy', 'map'],
    'goal': {'kind': 'wells', 'n': 3, 'holdMs': 45000, 'text': 'Hold 3 oil wells for 45 seconds'},
    'stars': [{'kind': 'time', 'ms': 540000, 'text': 'Finish within 9:00'}, {'kind': 'losses', 'n': 3, 'text': 'Lose at most 3 units'}],
    'reward': {'metallo': 260, 'benzina': 400, 'cibo': 220},
    'script': [
        beat({'on': 'start'}, cam(LINZ, 7),
             say('Spoils of war', 'Top of the screen: SPOILS, your metal, fuel and food. Every province you hold produces them each minute. '
                 'Plains grow food, hills and mountains give metal, dry land gives fuel. Units eat them too: infantry food, '
                 'artillery metal, vehicles fuel.', pose='brief'), id='s'),
        beat({'on': 'after', 'beat': 's', 'ms': 1000}, unlock('economy', 'map'),
             say('The ledger', 'Two new buttons. ECONOMY shows what comes in and what your army costs every minute: if the number is red, '
                 'you are spending more than you make. MAP opens the whole theatre at once.'),
             note('OPEN ECONOMY, THEN TAKE LAND TOWARDS VIENNA'), id='e', need='s'),
        beat({'on': 'provinces', 'n': 12}, cam(WELLS, 8), mark('wells', WELLS, 'Oil field', 'goal'),
             say('Black gold', 'There: the oil field north-east of Vienna. A province with a well gives several times more fuel than '
                 'normal land. Take three wells and hold them while the tankers load.', pose='point'), need='e'),
        beat({'on': 'provinces', 'n': 15}, wake, arrow('t', GYOR, WELLS, 'enemy'),
             say('The Throne wants it too', 'Grey Throne columns are leaving Gyor for the same wells. They will not wait for you to finish.',
                 pose='warn'), need='e'),
        beat({'on': 'contact'}, unarrow('t'), need='e'),
    ],
}

# ---------- 2: costruire ----------
m2 = {
    'id': 'c2m2', 'title': 'The Factory Line', 'kind': 'difesa', 'place': 'Bratislava', 'image': 'ev-ingegnere',
    'briefing': [
        'COMMAND: Oil is not enough. Land only gives what it gives, unless you build on it.',
        'COMMAND: Put factories, farms and refineries behind the river while it is quiet.',
        'INTERCEPT: Gyor command: the strangers are digging in at Bratislava. Burn it before it grows.',
    ],
    'area': {'countries': ['Austria', 'Slovakia', 'Hungary'], 'box': [15.5, 46.9, 19.6, 49.0]},
    'you': {'at': BRATISLAVA, 'land': 12, 'army': {'fanteria': 8, 'artiglieria': 3}, 'troops': 360, 'loot': 400},
    'enemies': [{'kind': 'empire', 'at': GYOR, 'land': 16, 'army': {'fanteria': 12, 'artiglieria': 3}, 'troops': 300}],
    'level': 1, 'ai': {'graceMs': 0, 'offensiveFirstMs': 10000, 'offensiveEveryMs': 45000}, 'timeMs': 0, 'calm': True,
    'lock': ['extract'],
    'goal': {'kind': 'works', 'n': 3, 'text': 'Build 3 works: a factory, a farm, a refinery'},
    'phases': [{'kind': 'hold', 'at': [BRATISLAVA], 'holdMs': 90000, 'text': 'Hold Bratislava for 90 seconds'}],
    'stars': [{'kind': 'losses', 'n': 3, 'text': 'Lose at most 3 units'}, {'kind': 'kills', 'n': 8, 'text': 'Destroy 8 units'}],
    'reward': {'metallo': 320, 'benzina': 160, 'cibo': 300},
    'script': [
        beat({'on': 'start'}, cam(BRATISLAVA, 8), unlock('build'),
             say('Build', 'BUILD, top right, opens the works. Pick one, then click one of your provinces. A factory doubles what the province '
                 'produces. A farm adds food, a refinery adds fuel. Each costs metal and some manpower, and takes a few seconds to finish.',
                 'BUILD, top right, opens the works. Pick one, then tap one of your provinces. A factory doubles what the province '
                 'produces. A farm adds food, a refinery adds fuel. Each costs metal and some manpower, and takes a few seconds to finish.',
                 pose='brief'),
             coach('build'), id='s'),
        beat({'on': 'cmd', 'k': 'wall'},
             note('BUILD ON SAFE PROVINCES, AWAY FROM THE BORDER'), need='s'),
        beat({'on': 'phase', 'n': 1}, wake, cam(GYOR, 7), arrow('g', GYOR, BRATISLAVA, 'enemy'),
             say('They come for it', 'Gyor saw the smoke of your chimneys. A full Throne attack is coming down the Danube. '
                 'Works can also defend: a BUNKER makes a province almost twice as hard to take. Put one on the road in, '
                 'draw your line behind it, and hold Bratislava.', pose='warn'),
             note('BUNKER ON THE ROAD, LINE BEHIND IT, HOLD BRATISLAVA')),
        beat({'on': 'contact'}, unarrow('g')),
    ],
}

# ---------- 3: pianure e corazzati ----------
m3 = {
    'id': 'c2m3', 'title': 'Danube Crossing', 'kind': 'conquista', 'place': 'Hungarian plain', 'image': 'home-pianura',
    'briefing': [
        'COMMAND: Past Gyor the land opens: no hills, no forests, a hundred kilometres of flat ground to Budapest.',
        'COMMAND: Flat ground belongs to engines. Armour and scouts are yours from today.',
        'INTERCEPT: Budapest garrison, to all posts: hold the bridges. Reinforcements in two days.',
    ],
    'area': {'countries': ['Hungary', 'Slovakia', 'Austria'], 'box': [15.0, 45.8, 21.6, 49.3]},
    'you': {'at': GYOR, 'land': 6, 'army': {'fanteria': 8, 'corazzati': 5, 'ricognitori': 3, 'artiglieria': 2}, 'troops': 520, 'loot': 250},
    'enemies': [{'kind': 'empire', 'at': BUDAPEST, 'land': 28, 'army': {'fanteria': 12, 'artiglieria': 3, 'ricognitori': 2}, 'bunkers': 4, 'troops': 340}],
    'level': 1, 'ai': {'graceMs': 0}, 'timeMs': 0, 'teach': ['corazzati', 'ricognitori'], 'lock': ['extract'],
    'goal': {'kind': 'take', 'at': [FEHERVAR], 'text': 'Race to Szekesfehervar and take it before they dig in'},
    'phases': [{'kind': 'take', 'at': [BUDAPEST], 'text': 'Take Budapest'}],
    'stars': [{'kind': 'time', 'ms': 600000, 'text': 'Finish within 10:00'}, {'kind': 'losses', 'n': 4, 'text': 'Lose at most 4 units'}],
    'reward': {'metallo': 360, 'benzina': 200, 'cibo': 300},
    'script': [
        beat({'on': 'start'}, cam([18.0, 47.4], 7), mark('feh', FEHERVAR, 'Szekesfehervar'),
             say('Engines on the plain', 'Armour costs 90 manpower and 7 fuel: tough, hard-hitting, it crushes infantry and scouts, and on '
                 'plains it moves faster than anything. Scouts are cheap and quick and see far, but they break easily. '
                 'In the hills both slow down: the plain is where they win.', pose='brief'), id='s'),
        beat({'on': 'take', 'at': FEHERVAR}, unmark('feh')),
        beat({'on': 'phase', 'n': 1}, cam(BUDAPEST, 8), mark('bud', BUDAPEST, 'Budapest', 'enemy'),
             say('The city', 'Budapest is a city behind bunkers. Armour is wasted against walls: artillery first, infantry to hold the streets, '
                 'armour round the sides to cut the roads behind the city.', pose='point')),
        beat({'on': 'take', 'at': BUDAPEST}, unmark('bud')),
    ],
}

# ---------- 4: il genio contro i carri ----------
m4 = {
    'id': 'c2m4', 'title': 'The Iron Plain', 'kind': 'difesa', 'place': 'Szeged', 'image': 'front-2',
    'briefing': [
        'INTERCEPT: Throne armour, Novi Sad: the southern plain is open. Roll north to Szeged.',
        'COMMAND: Now they have armour too, and more of it. Infantry in the open will not stop it.',
        'COMMAND: Engineers have arrived. They dig, and they hate tanks.',
    ],
    'area': {'countries': ['Hungary', 'Serbia', 'Romania'], 'box': [17.6, 44.2, 22.8, 47.6]},
    'you': {'at': SZEGED, 'land': 10, 'army': {'fanteria': 8, 'genio': 4, 'artiglieria': 4, 'corazzati': 2}, 'troops': 460, 'loot': 250},
    'enemies': [{'kind': 'empire', 'at': NOVISAD, 'land': 20, 'army': {'corazzati': 10, 'fanteria': 8, 'ricognitori': 2}, 'troops': 320}],
    'level': 1, 'ai': {'graceMs': 0, 'offensiveFirstMs': 25000, 'offensiveEveryMs': 60000}, 'timeMs': 0, 'calm': True,
    'teach': ['genio'], 'lock': ['extract'],
    'goal': {'kind': 'kills', 'n': 8, 'text': 'Stop the armour: destroy 8 units'},
    'phases': [{'kind': 'take', 'at': [ZRENJANIN], 'text': 'Counterattack: take Zrenjanin'}],
    'stars': [{'kind': 'losses', 'n': 4, 'text': 'Lose at most 4 units'}, {'kind': 'keep', 'text': 'Never lose Szeged'}],
    'reward': {'metallo': 340, 'benzina': 180, 'cibo': 320},
    'script': [
        beat({'on': 'start'}, cam(SZEGED, 8),
             say('Dig in', 'Engineers fortify the tiles around them and stop armour cold. Put them in front, artillery behind them: '
                 'artillery beats armour from range. Keep your own armour back as a reserve for the counterattack.', pose='brief'),
             note('ENGINEERS IN FRONT, ARTILLERY BEHIND, THEN DRAW YOUR LINE'), id='s'),
        beat({'on': 'cmd', 'k': 'hold'}, wake, arrow('n', NOVISAD, SZEGED, 'enemy'),
             say('Armour on the plain', 'Here they come. Pause when they hit the line, and look at who is fighting whom.', pose='warn'), need='s'),
        beat({'on': 'time', 'ms': 45000}, wake),
        beat({'on': 'contact'}, unarrow('n'), need='s'),
        beat({'on': 'phase', 'n': 1}, cam(ZRENJANIN, 8), mark('zre', ZRENJANIN, 'Zrenjanin', 'enemy'),
             say('Now ours', 'Their armour is burning on the plain. Send your own armour forward with infantry behind it and take Zrenjanin.',
                 pose='proud')),
        beat({'on': 'take', 'at': ZRENJANIN}, unmark('zre')),
    ],
}

# ---------- 5: le sacche ----------
m5 = {
    'id': 'c2m5', 'title': 'The Puszta Pocket', 'kind': 'sacca', 'place': 'Great Plain', 'image': 'front-1',
    'briefing': [
        'COMMAND: The Throne army on the Great Plain is strong in front and thin behind.',
        'COMMAND: Do not push it back. Go round it. A surrounded army has no road home.',
        'INTERCEPT: Debrecen to the front: hold every position. No retreat is authorised.',
    ],
    'area': {'countries': ['Hungary', 'Romania'], 'box': [18.4, 45.6, 24.0, 49.1]},
    'you': {'at': SZOLNOK, 'land': 12, 'army': {'fanteria': 10, 'corazzati': 6, 'ricognitori': 3, 'artiglieria': 3}, 'troops': 560, 'loot': 250},
    'enemies': [{'kind': 'empire', 'at': DEBRECEN, 'land': 24, 'army': {'fanteria': 14, 'artiglieria': 3, 'genio': 2}, 'bunkers': 3, 'troops': 320}],
    'level': 1, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': ['extract'],
    'goal': {'kind': 'take', 'at': [HAJDU, BERETTYO], 'text': 'Close the pincers: take Hajdunanas and Berettyoujfalu'},
    'phases': [{'kind': 'take', 'at': [DEBRECEN], 'text': 'Take Debrecen'}],
    'stars': [{'kind': 'pocket', 'n': 2, 'text': 'Make 2 units surrender in a pocket'}, {'kind': 'losses', 'n': 4, 'text': 'Lose at most 4 units'}],
    'reward': {'metallo': 380, 'benzina': 220, 'cibo': 340},
    'script': [
        beat({'on': 'start'}, cam([21.3, 47.5], 7), mark('n', HAJDU, 'Hajdunanas'), mark('s', BERETTYO, 'Berettyoujfalu'),
             say('Go round', 'Units need a road back to their land. Cut it and they starve: no healing, weaker blows, and once their '
                 'health drops they give up. Send armour round both sides of their front, take the two towns behind it and the ring is closed.', pose='brief'),
             id='s'),
        beat({'on': 'after', 'beat': 's', 'ms': 1000},
             say('Regions', 'One more order for your groups: REGIONS. Select units, press it and drag over the provinces you want: '
                 'the units split the work and take them all. Use it to close the ring fast.',
                 'One more order for your groups: REGIONS. Select units, tap it and drag your finger over the provinces you want: '
                 'the units split the work and take them all. Use it to close the ring fast.'),
             coach('zone'), id='r', need='s'),
        beat({'on': 'cmd', 'k': 'zone'}, note('CLOSE THE RING BEHIND THEIR FRONT'), need='r'),
        beat({'on': 'phase', 'n': 1}, unmark('n'), unmark('s'), cam(DEBRECEN, 8), mark('deb', DEBRECEN, 'Debrecen', 'enemy'),
             say('The ring is closed', 'Everything inside the ring is cut off: it will weaken and give up. Debrecen has only its garrison left: take it.', pose='proud')),
        beat({'on': 'take', 'at': DEBRECEN}, unmark('deb')),
    ],
}

# ---------- 6: la fortezza del Trono ----------
m6 = {
    'id': 'c2m6', 'title': "The Throne's Fortress", 'kind': 'assedio', 'place': 'Bucharest', 'image': 'm-bucarest',
    'briefing': [
        'COMMAND: Bucharest. The Grey Throne kept its oil money and its best regiments here.',
        'COMMAND: Everything you learned this year, at once. Their whole army is in the ring of forts.',
        'INTERCEPT: The Throne himself, to the garrison: not one step back. Not one.',
    ],
    'area': {'countries': ['Romania', 'Bulgaria'], 'box': [22.8, 42.4, 29.4, 46.2]},
    'you': {'at': PITESTI, 'land': 8, 'army': {'fanteria': 12, 'corazzati': 7, 'artiglieria': 6, 'genio': 3, 'ricognitori': 4}, 'troops': 720, 'loot': 400},
    'enemies': [{'kind': 'empire', 'at': BUCHAREST, 'land': 32, 'army': {'fanteria': 16, 'artiglieria': 5, 'corazzati': 6, 'genio': 4}, 'bunkers': 9, 'troops': 540}],
    'level': 2, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': ['extract'],
    'goal': {'kind': 'take', 'at': [FORTS], 'text': 'Break the outer ring of forts'},
    'phases': [{'kind': 'take', 'at': [BUCHAREST], 'text': 'Take Bucharest'}],
    'stars': [{'kind': 'time', 'ms': 900000, 'text': 'Finish within 15:00'}, {'kind': 'cities', 'n': 4, 'text': 'Take 4 cities'}],
    'reward': {'metallo': 600, 'benzina': 360, 'cibo': 520},
    'script': [
        beat({'on': 'start'}, cam(FORTS, 7), mark('forts', FORTS, 'Outer forts', 'enemy'),
             say('The last order', 'Last new order: ATTACK NATION. Select a group, press it and click their land: your units pick their own '
                 'targets along the whole border. Use it on a wide front; use a single target when you need to break one point.',
                 'Last new order: ATTACK NATION. Select a group, tap it and tap their land: your units pick their own '
                 'targets along the whole border. Use it on a wide front; use a single target when you need to break one point.',
                 pose='brief'),
             coach('nation'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('forts'), cam(BUCHAREST, 8), mark('buc', BUCHAREST, 'Bucharest', 'enemy'),
             say('The city', 'The outer ring is broken. Bucharest is ahead: build, raise units, cut its roads and take it.', pose='warn')),
        beat({'on': 'take', 'at': BUCHAREST}, unmark('buc')),
    ],
}

write_chapter(1, 'Beyond the Alps lies the oil of the Danube. Learn to feed an army, then break the Grey Throne at home.',
              [m1, m2, m3, m4, m5, m6])
