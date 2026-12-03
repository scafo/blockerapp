# Capitolo III della campagna, The Rhine Houses (piano approvato il 3 dicembre 2026: coste, mare e cannoniere, porti e
# sbarchi, città, ferrovie, ospedali, due fronti). Battaglie da 20 a 50 reparti per parte, contro le Case del Reno
# (aristocrazia). Uso: python3 scripts/campaign-ch3.py
from campaign_lib import say, coach, note, cam, mark, unmark, arrow, unarrow, unlock, spawn, wake, beat, write_chapter

HOUSES = 'aristocrazia'
METZ, SAAR, KLAUTERN = [6.18, 49.12], [6.99, 49.24], [7.77, 49.44]
TRIER, MAINZ, FRANKFURT = [6.64, 49.75], [8.27, 50.0], [8.68, 50.11]
EMDEN, LEEUWARDEN, DENHELDER, AMSTERDAM = [7.21, 53.37], [5.8, 53.2], [4.76, 52.96], [4.9, 52.37]
KIEL, ODENSE, COPENHAGEN = [10.13, 54.32], [10.39, 55.4], [12.57, 55.68]
MARBURG, KASSEL, ERFURT = [8.77, 50.81], [9.48, 51.31], [11.03, 50.98]
AACHEN, COLOGNE, DUSSELDORF = [6.08, 50.78], [6.96, 50.94], [6.78, 51.23]
LOCK = ['extract']

# ---------- 1: le città ----------
m1 = {
    'id': 'c3m1', 'title': 'The Saar Gap', 'kind': 'conquista', 'place': 'Saarland', 'image': 'front-2',
    'briefing': [
        'INTERCEPT: ...the Saar mills ship to Cologne on Thursdays. Guard doubled. House Kessler.',
        'COMMAND: The Rhine Houses buy armies the way others buy coal. Their line starts here, in the mill towns.',
        'COMMAND: Take Saarbrucken and Kaiserslautern and the mills stop shipping.',
    ],
    'area': {'countries': ['France', 'Germany', 'Luxembourg'], 'box': [5.4, 48.3, 8.9, 50.3]},
    'you': {'at': METZ, 'land': 8, 'army': {'fanteria': 10, 'corazzati': 4, 'artiglieria': 3, 'genio': 2, 'ricognitori': 2}, 'troops': 560, 'loot': 400},
    'enemies': [{'kind': 'empire', 'at': SAAR, 'land': 22, 'civ': HOUSES, 'army': {'fanteria': 12, 'corazzati': 4, 'artiglieria': 3}, 'bunkers': 5, 'troops': 420}],
    'level': 2, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [SAAR, KLAUTERN], 'text': 'Take Saarbrucken and Kaiserslautern'},
    'stars': [{'kind': 'cities', 'n': 3, 'text': 'Take 3 cities'}, {'kind': 'losses', 'n': 5, 'text': 'Lose at most 5 units'}],
    'reward': {'metallo': 420, 'benzina': 240, 'cibo': 360},
    'script': [
        beat({'on': 'start'}, cam(SAAR, 7), mark('saar', SAAR, 'Saarbrucken', 'enemy'), mark('kl', KLAUTERN, 'Kaiserslautern', 'enemy'),
             say('The new enemy', 'The Rhine Houses: rich, well armed, and they fight from their towns. A new power, a new colour on the map.',
                 pose='brief'), id='s'),
        beat({'on': 'after', 'beat': 's', 'ms': 800},
             say('Cities', 'Look for the city markers. A city produces four times what a province does, it defends better, and it is the only place '
                 'where you can raise new units. Every city you take feeds your army; every city you lose starves it.'), need='s'),
        beat({'on': 'take', 'at': SAAR}, unmark('saar'),
             say('Rails', 'Saarbrucken is ours. Your columns are slow on this long front: from BUILD, a RAILWAY makes units move much faster '
                 'in that province and the ones around it. Lay one behind your front, between your cities.'), need='s'),
        beat({'on': 'take', 'at': KLAUTERN}, unmark('kl')),
    ],
}

# ---------- 2: rifornimenti e ospedali ----------
m2 = {
    'id': 'c3m2', 'title': 'Crossing the Rhine', 'kind': 'conquista', 'place': 'Middle Rhine', 'image': 'front-3',
    'briefing': [
        'RADAR: Every bridge between Koblenz and Mainz is wired. The Houses will blow them when we come.',
        'COMMAND: A long march into their land. Your columns will run ahead of their supply.',
        'COMMAND: Mainz first, then Frankfurt, the bank of the Houses.',
    ],
    'area': {'countries': ['Germany', 'Luxembourg'], 'box': [5.8, 48.8, 10.5, 51.4]},
    'you': {'at': TRIER, 'land': 6, 'army': {'fanteria': 12, 'corazzati': 4, 'artiglieria': 4, 'genio': 2, 'ricognitori': 2}, 'troops': 600, 'loot': 450},
    'enemies': [{'kind': 'empire', 'at': FRANKFURT, 'land': 34, 'civ': HOUSES, 'army': {'fanteria': 14, 'corazzati': 4, 'artiglieria': 3, 'genio': 1}, 'bunkers': 6, 'troops': 450}],
    'level': 2, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [MAINZ], 'text': 'Take Mainz'},
    'phases': [{'kind': 'take', 'at': [FRANKFURT], 'text': 'Take Frankfurt'}],
    'stars': [{'kind': 'time', 'ms': 720000, 'text': 'Finish within 12:00'}, {'kind': 'losses', 'n': 5, 'text': 'Lose at most 5 units'}],
    'reward': {'metallo': 440, 'benzina': 260, 'cibo': 380},
    'script': [
        beat({'on': 'start'}, cam([7.5, 50.0], 7), mark('mainz', MAINZ, 'Mainz', 'enemy'),
             say('A long road', 'Mainz is far. The further your units go from home, the thinner their supply: open LINES and watch the roads '
                 'turn from green to red as you advance.', pose='brief'), id='s'),
        beat({'on': 'after', 'beat': 's', 'ms': 800},
             say('Feed the front', 'Two works keep a long front alive. A SUPPLY DEPOT carries supply forward from it, like a new home behind the line. '
                 'A HOSPITAL heals the units in it and next to it three times faster. Build them where your army stops to rest.'),
             note('BUILD A SUPPLY DEPOT AND A HOSPITAL BEHIND YOUR FRONT'), need='s'),
        beat({'on': 'phase', 'n': 1}, unmark('mainz'), cam(FRANKFURT, 8), mark('fra', FRANKFURT, 'Frankfurt', 'enemy'),
             say('The bank', 'Mainz is ours and the Rhine is crossed. Frankfurt is the treasury of the Houses: they will defend it hard.', pose='warn')),
        beat({'on': 'take', 'at': FRANKFURT}, unmark('fra')),
    ],
}

# ---------- 3: le cannoniere ----------
m3 = {
    'id': 'c3m3', 'title': 'The North Sea Coast', 'kind': 'conquista', 'place': 'Frisian coast', 'image': 'home-costa',
    'briefing': [
        'RADAR: The Houses move their steel by sea, along the Frisian coast to Amsterdam.',
        'COMMAND: The coast road is dikes and canals: hard to march, easy to shell from the water.',
        'COMMAND: The navy yard at Emden has given us gunboats. Use them.',
    ],
    'area': {'countries': ['Netherlands', 'Germany'], 'box': [3.8, 51.9, 8.0, 53.9]},
    'you': {'at': EMDEN, 'land': 3, 'army': {'fanteria': 10, 'cannoniera': 4, 'artiglieria': 3, 'genio': 2, 'corazzati': 3}, 'troops': 600, 'loot': 450},
    'enemies': [{'kind': 'empire', 'at': AMSTERDAM, 'land': 22, 'civ': HOUSES, 'army': {'fanteria': 14, 'artiglieria': 4, 'cannoniera': 2, 'corazzati': 2}, 'bunkers': 5, 'troops': 450}],
    'level': 2, 'ai': {'graceMs': 0}, 'timeMs': 0, 'teach': ['cannoniera'], 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [LEEUWARDEN, DENHELDER], 'text': 'Take Leeuwarden and the port of Den Helder'},
    'phases': [{'kind': 'take', 'at': [AMSTERDAM], 'text': 'Take Amsterdam'}],
    'stars': [{'kind': 'kills', 'n': 10, 'text': 'Destroy 10 units'}, {'kind': 'losses', 'n': 5, 'text': 'Lose at most 5 units'}],
    'reward': {'metallo': 460, 'benzina': 300, 'cibo': 380},
    'script': [
        beat({'on': 'start'}, cam([5.6, 53.1], 7), mark('lw', LEEUWARDEN, 'Leeuwarden', 'enemy'), mark('dh', DENHELDER, 'Den Helder', 'enemy'),
             say('Gunboats', 'Gunboats sail along the coast and fire four tiles inland: a moving battery that infantry cannot reach. '
                 'They cost 85 manpower and 6 fuel and are raised in coastal cities. Send them ahead of your column and shell '
                 'every coastal bunker before your men go in.', pose='brief'), id='s'),
        beat({'on': 'take', 'at': LEEUWARDEN}, unmark('lw'),
             say('Ports', 'From BUILD, a PORT in a coastal province lets your ships sail further from it and makes your units stronger at sea. '
                 'Build one at Leeuwarden: the next mission starts from the sea.'), need='s'),
        beat({'on': 'phase', 'n': 1}, unmark('dh'), cam(AMSTERDAM, 8), mark('ams', AMSTERDAM, 'Amsterdam', 'enemy'),
             say('The harbour city', 'Amsterdam is all water and bridges. Gunboats in the harbour, infantry along the dikes.', pose='point')),
        beat({'on': 'take', 'at': AMSTERDAM}, unmark('ams')),
    ],
}

# ---------- 4: gli sbarchi ----------
m4 = {
    'id': 'c3m4', 'title': 'The Danish Straits', 'kind': 'conquista', 'place': 'Danish islands', 'image': 'intro-colonna',
    'briefing': [
        'INTERCEPT: ...the Copenhagen yards are House property now. Steel ships out through the Sound every night.',
        'COMMAND: The islands have no road to us. We go over the water.',
        'COMMAND: Land on Funen, then on Zealand. Copenhagen closes the Baltic to the Houses.',
    ],
    'area': {'countries': ['Denmark', 'Germany'], 'box': [8.0, 53.8, 13.0, 57.6]},
    'you': {'at': KIEL, 'land': 10, 'army': {'fanteria': 14, 'cannoniera': 5, 'artiglieria': 3, 'corazzati': 4, 'genio': 2}, 'troops': 680, 'loot': 500},
    'enemies': [{'kind': 'empire', 'at': COPENHAGEN, 'land': 22, 'civ': HOUSES, 'army': {'fanteria': 14, 'artiglieria': 4, 'cannoniera': 3, 'corazzati': 3}, 'bunkers': 6, 'troops': 460}],
    'level': 2, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [ODENSE], 'text': 'Land on Funen and take Odense'},
    'phases': [{'kind': 'take', 'at': [COPENHAGEN], 'text': 'Cross to Zealand and take Copenhagen'}],
    'stars': [{'kind': 'time', 'ms': 780000, 'text': 'Finish within 13:00'}, {'kind': 'losses', 'n': 6, 'text': 'Lose at most 6 units'}],
    'reward': {'metallo': 480, 'benzina': 320, 'cibo': 400},
    'script': [
        beat({'on': 'start'}, cam(ODENSE, 7), mark('od', ODENSE, 'Odense', 'enemy'),
             say('Over the water', 'Units cross the sea by themselves: select infantry and click a coast across the water. They board boats, '
                 'and on boats they are weak. A landing next to your gunboats costs much less and survives: escort every crossing.',
                 'Units cross the sea by themselves: select infantry and tap a coast across the water. They board boats, '
                 'and on boats they are weak. A landing next to your gunboats costs much less and survives: escort every crossing.',
                 pose='brief'),
             note('GUNBOATS FIRST, THEN LAND THE INFANTRY ON FUNEN'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('od'), cam(COPENHAGEN, 7), mark('cph', COPENHAGEN, 'Copenhagen', 'enemy'),
             say('The Sound', 'Funen is ours. One more crossing, the wider one, to Zealand. Land away from the bunkers of Copenhagen '
                 'and march in from the land side.', pose='warn')),
        beat({'on': 'take', 'at': COPENHAGEN}, unmark('cph')),
    ],
}

# ---------- 5: due fronti ----------
m5 = {
    'id': 'c3m5', 'title': 'Two Fronts', 'kind': 'difesa', 'place': 'Hesse', 'image': 'front-1',
    'briefing': [
        'INTERCEPT: ...the Throne is not dead. Ostrov has gathered what was left in Thuringia.',
        'COMMAND: The Houses from the west, the Throne from the east, and Kassel in between. Us.',
        'COMMAND: One army cannot be in two places. Split it, and give each half its own job.',
    ],
    'area': {'countries': ['Germany'], 'box': [7.0, 49.8, 12.6, 52.4]},
    'you': {'at': KASSEL, 'land': 14, 'army': {'fanteria': 16, 'corazzati': 6, 'artiglieria': 5, 'genio': 3, 'ricognitori': 3}, 'troops': 720, 'loot': 500},
    'enemies': [
        {'kind': 'empire', 'at': MARBURG, 'land': 16, 'civ': HOUSES, 'army': {'fanteria': 12, 'corazzati': 4, 'artiglieria': 3}, 'troops': 420},
        {'kind': 'empire', 'at': ERFURT, 'land': 20, 'civ': 'imperium', 'army': {'fanteria': 12, 'corazzati': 5, 'artiglieria': 2}, 'troops': 420},
    ],
    'level': 2, 'ai': {'graceMs': 0, 'offensiveFirstMs': 30000, 'offensiveEveryMs': 55000}, 'timeMs': 0, 'calm': True, 'lock': LOCK,
    'goal': {'kind': 'hold', 'at': [KASSEL], 'holdMs': 150000, 'text': 'Hold Kassel for two and a half minutes'},
    'phases': [{'kind': 'take', 'at': [MARBURG], 'text': 'Counterattack west: take Marburg'}],
    'stars': [{'kind': 'kills', 'n': 14, 'text': 'Destroy 14 units'}, {'kind': 'keep', 'text': 'Never lose Kassel'}],
    'reward': {'metallo': 500, 'benzina': 300, 'cibo': 460},
    'script': [
        beat({'on': 'start'}, cam(KASSEL, 6),
             say('Two fronts', 'Two powers, two directions. Select the western half of your army and press + GROUP: it becomes one group with '
                 'a number, and that number on your keyboard (or the group bar) selects it again in one move. Do the same with the eastern half.',
                 'Two powers, two directions. Select the western half of your army and tap + GROUP: it becomes one group, '
                 'and the group bar selects it again in one tap. Do the same with the eastern half.', pose='brief'),
             note('MAKE TWO GROUPS, ONE FOR EACH FRONT'), id='s'),
        beat({'on': 'cmd', 'k': 'band'}, note('NOW GIVE EACH GROUP ITS OWN LINE'), id='g', need='s'),
        beat({'on': 'cmd', 'k': 'hold'}, wake, arrow('w', MARBURG, KASSEL, 'enemy'), arrow('e', ERFURT, KASSEL, 'enemy'),
             say('From both sides', 'Both of them at once. Do not chase: hold your two lines and move the reserve where the line bends.', pose='warn'),
             need='s'),
        beat({'on': 'time', 'ms': 75000}, wake),
        beat({'on': 'contact'}, unarrow('w'), unarrow('e'), need='s'),
        beat({'on': 'phase', 'n': 1}, cam(MARBURG, 7), mark('mar', MARBURG, 'Marburg', 'enemy'),
             say('Turn west', 'Kassel held. The Houses are the weaker of the two now: leave the eastern group on its line and send the western one '
                 'to Marburg.', pose='proud')),
        beat({'on': 'take', 'at': MARBURG}, unmark('mar')),
    ],
}

# ---------- 6: la corte della Duchessa ----------
m6 = {
    'id': 'c3m6', 'title': "The Duchess's Court", 'kind': 'assedio', 'place': 'Cologne', 'image': 'front-6',
    'briefing': [
        'INTERCEPT: ...the Court will not leave Cologne. The cathedral has stood for six hundred years. Amalie von Kessler.',
        'COMMAND: The seat of the Rhine Houses. Bunkers in every square, armour in the parks, ships on the river.',
        'COMMAND: Take Cologne and Dusseldorf and the Houses are finished.',
    ],
    'area': {'countries': ['Germany', 'Belgium', 'Netherlands'], 'box': [5.2, 50.0, 8.6, 51.9]},
    'you': {'at': AACHEN, 'land': 10, 'army': {'fanteria': 22, 'corazzati': 8, 'artiglieria': 8, 'genio': 4, 'ricognitori': 4, 'cannoniera': 2}, 'troops': 900, 'loot': 600},
    'enemies': [{'kind': 'empire', 'at': COLOGNE, 'land': 34, 'civ': HOUSES, 'army': {'fanteria': 24, 'corazzati': 8, 'artiglieria': 6, 'genio': 4, 'cannoniera': 2}, 'bunkers': 12, 'troops': 700}],
    'level': 3, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [DUSSELDORF], 'text': 'Take Dusseldorf'},
    'phases': [{'kind': 'take', 'at': [COLOGNE], 'text': 'Take Cologne'}],
    'stars': [{'kind': 'time', 'ms': 1080000, 'text': 'Finish within 18:00'}, {'kind': 'cities', 'n': 5, 'text': 'Take 5 cities'}],
    'reward': {'metallo': 700, 'benzina': 420, 'cibo': 620},
    'script': [
        beat({'on': 'start'}, cam(COLOGNE, 7), mark('dus', DUSSELDORF, 'Dusseldorf', 'enemy'),
             say('The court', 'Everything at once, the biggest army you have led. Cities to raise units, rails and depots to move them, '
                 'artillery for the bunkers, gunboats on the Rhine. Dusseldorf first, then the Court.', pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('dus'), cam(COLOGNE, 8), mark('col', COLOGNE, 'Cologne', 'enemy'),
             say('The cathedral city', 'Dusseldorf is ours. Cologne is ringed with bunkers: surround it, cut its roads, then go in.', pose='warn')),
        beat({'on': 'take', 'at': COLOGNE}, unmark('col')),
    ],
}

write_chapter(2, 'The Rhine Houses trade with everyone and answer to no one. Their factories, ports and banks feed every war in Europe.',
              [m1, m2, m3, m4, m5, m6])
