# Capitolo IV della campagna, The Lantern Council (Nico, 3 dicembre 2026: niente abilità aeree, tolte dalla partita il
# 27 novembre; il capitolo insegna nebbia e ricognitori, radar, montagne e logistica, le offensive annunciate, le sacche in
# grande). Battaglie da 25 a 55 reparti per parte nel Caucaso, contro il Consiglio delle Lanterne (cabal).
# Uso: python3 scripts/campaign-ch4.py
from campaign_lib import say, coach, note, cam, mark, unmark, arrow, unarrow, unlock, spawn, garrison, wave, wake, beat, write_chapter

COUNCIL = 'cabal'
NOVOROSSIYSK, KRASNODAR, MAYKOP = [37.77, 44.72], [38.97, 45.04], [40.1, 44.61]
PYATIGORSK, NALCHIK, VLADIKAVKAZ = [43.06, 44.04], [43.62, 43.49], [44.68, 43.02]
TBILISI, GANJA, GORI = [44.79, 41.72], [46.36, 40.68], [44.11, 41.98]
MOZDOK, GROZNY, MAKHACHKALA = [44.65, 43.74], [45.69, 43.32], [47.5, 42.98]
SHEKI, SHAMAKHI, BAKU = [47.17, 41.2], [48.64, 40.63], [49.87, 40.41]
TIKHORETSK, BESLAN, DARIAL, KIZLYAR, DERBENT, HAJIQABUL = [40.12, 45.85], [44.2, 43.3], [44.64, 42.66], [46.71, 43.85], [48.29, 42.06], [48.9, 40.1]
LOCK = ['extract']

# ---------- 1: la nebbia ----------
m1 = {
    'id': 'c4m1', 'title': 'Into the Fog', 'kind': 'conquista', 'place': 'Kuban', 'image': 'm-nebbia',
    'briefing': [
        'RADAR: Lantern convoys leave Novorossiysk every night. Lights out, no flags.',
        'COMMAND: The Council does not stand in the open like the Throne. It hides, and it waits.',
        'COMMAND: You cannot fight what you cannot see. Learn to look first.',
    ],
    'area': {'countries': ['Russia'], 'box': [36.6, 43.9, 41.2, 46.4]},
    'you': {'at': NOVOROSSIYSK, 'land': 6, 'army': {'fanteria': 14, 'corazzati': 5, 'ricognitori': 5, 'artiglieria': 4}, 'troops': 700, 'loot': 450},
    'enemies': [{'kind': 'empire', 'at': KRASNODAR, 'land': 26, 'civ': COUNCIL, 'army': {'fanteria': 5, 'ricognitori': 2}, 'bunkers': 4, 'troops': 300}],
    'garrisons': [garrison(KRASNODAR, fanteria=9, artiglieria=3, corazzati=3)],
    'level': 2, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [KRASNODAR], 'text': 'Take Krasnodar'},
    'phases': [{'kind': 'hold', 'at': [KRASNODAR], 'holdMs': 60000, 'text': 'Hold Krasnodar for 60 seconds'}],
    'stars': [{'kind': 'losses', 'n': 5, 'text': 'Lose at most 5 units'}, {'kind': 'kills', 'n': 12, 'text': 'Destroy 12 units'}],
    'reward': {'metallo': 520, 'benzina': 320, 'cibo': 440},
    'script': [
        beat({'on': 'start'}, cam([38.4, 44.9], 6),
             say('The fog', 'The darker land is fog: you see only near your units and your provinces. Enemy units in the fog are not shown, '
                 'and a red province can hide an army or nothing at all. The Council uses it: it waits for you to walk into it.', pose='brief'),
             id='s'),
        beat({'on': 'after', 'beat': 's', 'ms': 800},
             say('Eyes ahead', 'Scouts see much further than any other unit. Send two ahead of your columns, one on each road, and only move '
                 'the main army where they have looked. A scout that dies has still told you where the enemy is.'),
             note('SEND SCOUTS AHEAD, THEN THE ARMY'), need='s'),
        beat({'on': 'contact'}, mark('kr', KRASNODAR, 'Krasnodar', 'enemy'), need='s'),
        beat({'on': 'phase', 'n': 1}, unmark('kr'), spawn(1, TIKHORETSK, {'fanteria': 7, 'corazzati': 3}),
             say('Out of the fog', 'Krasnodar is ours. Now it is your turn to be watched: the Council has columns in the fog that you never saw. '
                 'Put scouts out on every road, keep the army in the city, and hold it for 60 seconds.', pose='warn'), id='p1'),
        beat({'on': 'after', 'beat': 'p1', 'ms': 20000}, spawn(1, MAYKOP, {'fanteria': 6, 'ricognitori': 3}),
             {'a': 'banner', 'title': 'Movement in the south', 'sub': 'A second column, somewhere on the Maykop road'}),
    ],
}

# ---------- 2: il radar ----------
m2 = {
    'id': 'c4m2', 'title': 'The Maykop Wells', 'kind': 'raid', 'place': 'Maykop', 'image': 'm-ploiesti',
    'briefing': [
        'INTERCEPT: ...Maykop to stop pumping if the Republic comes. Fire the wells. Moreau.',
        'COMMAND: Take the wells before they burn, then hold them. The Council will come back in the night.',
        'COMMAND: An army that sees the attack coming is half way to beating it.',
    ],
    'area': {'countries': ['Russia'], 'box': [37.6, 43.4, 42.4, 45.8]},
    'you': {'at': KRASNODAR, 'land': 10, 'army': {'fanteria': 16, 'corazzati': 5, 'ricognitori': 3, 'artiglieria': 5, 'genio': 2}, 'troops': 720, 'loot': 600},
    'enemies': [{'kind': 'empire', 'at': MAYKOP, 'land': 24, 'civ': COUNCIL, 'army': {'fanteria': 8, 'corazzati': 3, 'ricognitori': 2}, 'bunkers': 3, 'troops': 300}],
    'garrisons': [garrison(MAYKOP, fanteria=8, artiglieria=3, corazzati=2)],
    'level': 2, 'ai': {'graceMs': 0, 'offensiveFirstMs': 60000, 'offensiveEveryMs': 55000}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'wells', 'n': 4, 'holdMs': 60000, 'text': 'Hold 4 oil wells for 60 seconds'},
    'phases': [{'kind': 'take', 'at': [MAYKOP], 'text': 'Take Maykop'}],
    'stars': [{'kind': 'time', 'ms': 720000, 'text': 'Finish within 12:00'}, {'kind': 'losses', 'n': 6, 'text': 'Lose at most 6 units'}],
    'reward': {'metallo': 480, 'benzina': 640, 'cibo': 420},
    'script': [
        beat({'on': 'start'}, cam(MAYKOP, 7), mark('may', MAYKOP, 'Maykop oil', 'goal'),
             say('Radar', 'Scouts move; a RADAR stays. From BUILD, a radar station lets you see far around its province, day and night, '
                 'without risking a unit. Build one on the side the enemy will come from, then take the wells.', pose='brief'),
             note('BUILD A RADAR FACING MAYKOP'), id='s'),
        beat({'on': 'time', 'ms': 50000},
             say('Read the warning', 'The Council announces its big attacks: a red warning at the top, a few seconds before the push. '
                 'When you see it, pause, look where it comes from on your radar, and move your reserve there.', pose='warn'), need='s'),
        *wave({'on': 'time', 'ms': 70000}, 1, MAYKOP, KRASNODAR, {'fanteria': 8, 'corazzati': 4, 'artiglieria': 2}, 'Council offensive', 'A strong column is leaving Maykop for your wells', 'w1'),
        beat({'on': 'phase', 'n': 1}, unmark('may'), cam(MAYKOP, 8), mark('mayk', MAYKOP, 'Maykop', 'enemy'),
             say('The town', 'The tankers are away. The wells will never be safe while the Council sits in Maykop: its garrison is the last one '
                 'on this side of the mountains. Take the town.', pose='point')),
        beat({'on': 'take', 'at': MAYKOP}, unmark('mayk')),
    ],
}

# ---------- 3: la strada militare ----------
m3 = {
    'id': 'c4m3', 'title': 'The Military Road', 'kind': 'sfondamento', 'place': 'Darial pass', 'image': 'm-strada-militare',
    'briefing': [
        'RADAR: One road through the mountains, Vladikavkaz to Tbilisi. Council columns on it, heading north.',
        'COMMAND: The highest mountains in Europe. Every valley is a fortress, every road is long.',
        'COMMAND: Nalchik, then Vladikavkaz: the door to the road.',
    ],
    'area': {'countries': ['Russia', 'Georgia'], 'box': [41.8, 41.8, 46.4, 44.6]},
    'you': {'at': PYATIGORSK, 'land': 5, 'army': {'fanteria': 18, 'artiglieria': 7, 'genio': 4, 'corazzati': 4, 'ricognitori': 3}, 'troops': 760, 'loot': 600},
    'enemies': [{'kind': 'empire', 'at': VLADIKAVKAZ, 'land': 26, 'civ': COUNCIL, 'army': {'fanteria': 5, 'ricognitori': 2}, 'bunkers': 9, 'troops': 300}],
    'garrisons': [garrison(NALCHIK, fanteria=7, artiglieria=3, genio=2), garrison(VLADIKAVKAZ, fanteria=10, artiglieria=4, genio=3),
                  garrison(DARIAL, 1, fanteria=6, artiglieria=3, genio=2)],
    'level': 2, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [NALCHIK], 'text': 'Take Nalchik'},
    'phases': [{'kind': 'hold', 'at': [NALCHIK], 'holdMs': 45000, 'text': 'Hold Nalchik against the counterattack'},
               {'kind': 'take', 'at': [VLADIKAVKAZ], 'text': 'Take Vladikavkaz, the door to the road'},
               {'kind': 'take', 'at': [DARIAL], 'text': 'Take the Darial pass'}],
    'stars': [{'kind': 'time', 'ms': 900000, 'text': 'Finish within 15:00'}, {'kind': 'losses', 'n': 7, 'text': 'Lose at most 7 units'}],
    'reward': {'metallo': 560, 'benzina': 340, 'cibo': 480},
    'script': [
        beat({'on': 'start'}, cam(NALCHIK, 7), mark('nal', NALCHIK, 'Nalchik', 'enemy'),
             say('High mountains', 'Here everything you learned in the Alps counts double. Mountains defend almost twice as well and slow every '
                 'unit, armour most of all. Supply roads are long: put a SUPPLY DEPOT behind every valley you take, a HOSPITAL '
                 'where the army rests, and let engineers and artillery open the bunkers.', pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('nal'), spawn(1, VLADIKAVKAZ, {'fanteria': 8, 'artiglieria': 2}), arrow('c', VLADIKAVKAZ, NALCHIK, 'enemy'),
             say('Downhill', 'Nalchik is ours. In the mountains the counterattack always comes downhill: a column is already on its way from '
                 'Vladikavkaz. A mountain town defends itself almost twice as well, so let them come to you. Hold for 45 seconds.', pose='warn'), id='p1'),
        beat({'on': 'after', 'beat': 'p1', 'ms': 25000}, unarrow('c')),
        beat({'on': 'phase', 'n': 2}, cam(VLADIKAVKAZ, 7), mark('vla', VLADIKAVKAZ, 'Vladikavkaz', 'enemy'),
             say('The door', 'They broke on Nalchik. Vladikavkaz guards the road south: the Council has dug in on every slope around it.', pose='warn')),
        beat({'on': 'phase', 'n': 3}, unmark('vla'), cam(DARIAL, 8), mark('dar', DARIAL, 'Darial pass', 'enemy'),
             say('The road itself', 'The door is open. Behind it the Military Road climbs to the Darial pass: one road, rock on both sides, '
                 'guns and engineers at the top. Bring your own guns up first and keep a depot close behind them.', pose='point')),
        beat({'on': 'take', 'at': DARIAL}, unmark('dar')),
    ],
}

# ---------- 4: le offensive ----------
m4 = {
    'id': 'c4m4', 'title': 'Tbilisi', 'kind': 'difesa', 'place': 'Georgia', 'image': 'm-tbilisi',
    'briefing': [
        'INTERCEPT: ...the lamps in Tbilisi are not to go out. The people must see the light holds.',
        'COMMAND: We are through the mountains and Tbilisi is ours. The Council wants it back, all of it at once.',
        'COMMAND: Their attacks come in waves, announced. Use the warning.',
    ],
    'area': {'countries': ['Georgia', 'Armenia', 'Azerbaijan'], 'box': [42.2, 40.0, 47.4, 42.8]},
    'you': {'at': TBILISI, 'land': 14, 'army': {'fanteria': 20, 'corazzati': 6, 'artiglieria': 7, 'genio': 4, 'ricognitori': 3}, 'troops': 800, 'loot': 600},
    'enemies': [{'kind': 'empire', 'at': GANJA, 'land': 28, 'civ': COUNCIL, 'army': {'fanteria': 14, 'corazzati': 5, 'artiglieria': 3, 'ricognitori': 3}, 'troops': 300}],
    'garrisons': [garrison(GANJA, fanteria=8, artiglieria=3, corazzati=3)],
    'level': 2, 'ai': {'graceMs': 0, 'offensiveFirstMs': 20000, 'offensiveEveryMs': 45000}, 'timeMs': 0, 'calm': True, 'lock': LOCK,
    'goal': {'kind': 'hold', 'at': [TBILISI], 'holdMs': 180000, 'text': 'Hold Tbilisi for three minutes'},
    'phases': [{'kind': 'take', 'at': [GANJA], 'text': 'Counterattack: take Ganja'}],
    'stars': [{'kind': 'kills', 'n': 18, 'text': 'Destroy 18 units'}, {'kind': 'keep', 'text': 'Never lose Tbilisi'}],
    'reward': {'metallo': 580, 'benzina': 360, 'cibo': 520},
    'script': [
        beat({'on': 'start'}, cam(TBILISI, 7),
             say('Waves', 'The Council attacks in offensives: a warning at the top, then a push along the whole front for a while, then a pause. '
                 'Between waves, repair: heal, rebuild bunkers, raise units. During a wave, hold and pause the game when you need to think.',
                 pose='brief'),
             note('DRAW YOUR LINES AND BUILD BUNKERS EAST OF TBILISI'), id='s'),
        beat({'on': 'cmd', 'k': 'hold'}, wake, arrow('e', GANJA, TBILISI, 'enemy'), need='s'),
        beat({'on': 'time', 'ms': 60000}, wake),
        beat({'on': 'contact'}, unarrow('e'), need='s'),
        *wave({'on': 'time', 'ms': 95000}, 1, GANJA, TBILISI, {'fanteria': 10, 'corazzati': 4, 'artiglieria': 2}, 'Second wave', 'Fresh Council infantry and armour on the Ganja road', 'w2'),
        *wave({'on': 'time', 'ms': 140000}, 1, GANJA, TBILISI, {'corazzati': 7, 'fanteria': 8, 'ricognitori': 3}, 'Third wave', 'Their armoured reserve is coming: this is the last push', 'w3'),
        beat({'on': 'phase', 'n': 1}, cam(GANJA, 7), mark('gan', GANJA, 'Ganja', 'enemy'),
             say('Their turn to wait', 'Three waves broke on Tbilisi. Their army is spent: go east and take Ganja before the next one forms.',
                 pose='proud')),
        beat({'on': 'take', 'at': GANJA}, unmark('gan')),
    ],
}

# ---------- 5: le sacche in grande ----------
m5 = {
    'id': 'c4m5', 'title': 'Grozny Burning', 'kind': 'sacca', 'place': 'Chechnya', 'image': 'm-grozny',
    'briefing': [
        "RADAR: Grozny's derricks are lit. The Council is pumping everything to Baku before we arrive.",
        'COMMAND: Their northern army sits around Grozny with the sea at its back. One road out: the coast road to Makhachkala.',
        'COMMAND: Take the coast road and nothing in Grozny goes home.',
    ],
    'area': {'countries': ['Russia'], 'box': [43.4, 42.2, 48.4, 44.8]},
    'you': {'at': MOZDOK, 'land': 12, 'army': {'fanteria': 20, 'corazzati': 9, 'ricognitori': 4, 'artiglieria': 7, 'genio': 3}, 'troops': 850, 'loot': 650},
    'enemies': [{'kind': 'empire', 'at': GROZNY, 'land': 30, 'civ': COUNCIL, 'army': {'fanteria': 6}, 'bunkers': 6, 'troops': 300}],
    # Grozny è forte di fronte (presidio grosso e fortificazioni): la strada giusta è il giro lungo per la costa
    'garrisons': [garrison(GROZNY, fanteria=14, artiglieria=5, genio=3, corazzati=3), garrison(KIZLYAR, 1, fanteria=4, ricognitori=2),
                  garrison(MAKHACHKALA, fanteria=6, artiglieria=2)],
    'level': 3, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [MAKHACHKALA], 'text': 'Cut the coast road: take Makhachkala'},
    'phases': [{'kind': 'kills', 'n': 9, 'text': 'Keep the road cut: destroy 9 units of the relief column'},
               {'kind': 'take', 'at': [GROZNY], 'text': 'Take Grozny'}],
    'stars': [{'kind': 'pocket', 'n': 4, 'text': 'Make 4 units surrender in a pocket'}, {'kind': 'losses', 'n': 8, 'text': 'Lose at most 8 units'}],
    'reward': {'metallo': 600, 'benzina': 500, 'cibo': 540},
    'script': [
        beat({'on': 'start'}, cam([46.4, 43.2], 6), mark('mak', MAKHACHKALA, 'Makhachkala', 'enemy'), arrow('a', MOZDOK, MAKHACHKALA),
             say('The long hook', 'Do not hit Grozny head on. Leave infantry on a line in front of it and send the armour on a long hook east '
                 'to the coast. When Makhachkala falls, everything around Grozny is cut off.', pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('mak'), unarrow('a'), spawn(1, DERBENT, {'fanteria': 8, 'corazzati': 4}), cam(DERBENT, 7),
             arrow('rel', DERBENT, MAKHACHKALA, 'enemy'),
             say('Closed, for now', 'The coast road is ours and Grozny is in the bag. Baku will not leave it there: a relief column is coming up '
                 'the coast from Derbent. Stop it at Makhachkala, with the sea on one side and the mountains on the other.', pose='warn'), id='p1'),
        beat({'on': 'after', 'beat': 'p1', 'ms': 25000}, unarrow('rel')),
        beat({'on': 'phase', 'n': 2}, cam(GROZNY, 7), mark('gro', GROZNY, 'Grozny', 'enemy'),
             say('Squeeze', 'Nobody else is coming. Grozny has been without supply since the road was cut: its garrison is weaker every minute. '
                 'Squeeze it from every side and let hunger do half the work.', pose='proud')),
        beat({'on': 'take', 'at': GROZNY}, unmark('gro')),
    ],
}

# ---------- 6: la città delle lanterne ----------
m6 = {
    'id': 'c4m6', 'title': 'The City of Lanterns', 'kind': 'assedio', 'place': 'Baku', 'image': 'front-5',
    'briefing': [
        'INTERCEPT: ...the light was given to us. It will not be taken. Chairman Moreau, to all lanterns.',
        'COMMAND: Baku, the oil capital of the Council. Every derrick a bunker, every street a trap.',
        'COMMAND: Shamakhi on the road, then the city.',
    ],
    'area': {'countries': ['Azerbaijan', 'Georgia'], 'box': [45.4, 39.2, 50.6, 42.0]},
    'you': {'at': SHEKI, 'land': 10, 'army': {'fanteria': 28, 'corazzati': 10, 'artiglieria': 9, 'genio': 5, 'ricognitori': 5}, 'troops': 1050, 'loot': 700},
    'enemies': [{'kind': 'empire', 'at': BAKU, 'land': 30, 'civ': COUNCIL, 'army': {'fanteria': 8, 'corazzati': 3, 'ricognitori': 3}, 'bunkers': 14, 'troops': 400}],
    'garrisons': [garrison(SHAMAKHI, fanteria=9, artiglieria=3, genio=2), garrison(HAJIQABUL, 1, fanteria=8, artiglieria=3, corazzati=3),
                  garrison(BAKU, fanteria=14, artiglieria=6, corazzati=5, genio=4)],
    'level': 3, 'ai': {'graceMs': 0, 'offensiveFirstMs': 120000, 'offensiveEveryMs': 90000}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [SHAMAKHI], 'text': 'Take Shamakhi'},
    'phases': [{'kind': 'hold', 'at': [SHAMAKHI], 'holdMs': 45000, 'text': 'Hold Shamakhi against the counterattack'},
               {'kind': 'take', 'at': [HAJIQABUL], 'text': 'Cut the southern road at Hajiqabul'},
               {'kind': 'take', 'at': [BAKU], 'text': 'Take Baku'}],
    'stars': [{'kind': 'time', 'ms': 1200000, 'text': 'Finish within 20:00'}, {'kind': 'cities', 'n': 5, 'text': 'Take 5 cities'}],
    'reward': {'metallo': 800, 'benzina': 700, 'cibo': 700},
    'script': [
        beat({'on': 'start'}, cam(SHAMAKHI, 7), mark('sha', SHAMAKHI, 'Shamakhi', 'enemy'),
             say('The last lantern', 'The biggest army you have commanded against the most bunkers you have seen. Scouts and radar to see, '
                 'depots and rails to move, artillery and engineers for the forts, armour for the hook. And they will counterattack.',
                 pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('sha'), spawn(1, BAKU, {'corazzati': 6, 'fanteria': 8}), arrow('c', BAKU, SHAMAKHI, 'enemy'),
             say('They answer', 'Shamakhi is ours, and Baku answers at once: armour and infantry are coming up the road to throw you back '
                 'into the hills. Hold the town for 45 seconds.', pose='warn'), id='p1'),
        beat({'on': 'after', 'beat': 'p1', 'ms': 25000}, unarrow('c')),
        beat({'on': 'phase', 'n': 2}, cam(HAJIQABUL, 7), mark('haj', HAJIQABUL, 'Hajiqabul', 'enemy'),
             say('The southern road', 'Baku is on a peninsula, and it lives on one road and one railway from the south. They meet at Hajiqabul. '
                 'Take the junction and the city has nowhere to go and nothing coming in.', pose='point')),
        beat({'on': 'phase', 'n': 3}, unmark('haj'), cam(BAKU, 7), mark('bak', BAKU, 'Baku', 'enemy'),
             say('The city', 'The neck is closed. Everything the Council has left is inside Baku, behind more bunkers than you have ever seen. '
                 'Guns and engineers for the forts, then everyone in.', pose='warn'), id='p3'),
        *wave({'on': 'after', 'beat': 'p3', 'ms': 12000}, 1, BAKU, HAJIQABUL, {'fanteria': 8, 'corazzati': 4, 'ricognitori': 3}, 'Breakout', 'The garrison is trying to break out to the south', 'w1'),
        beat({'on': 'take', 'at': BAKU}, unmark('bak')),
    ],
}

write_chapter(3, 'Baku burns day and night. The Council keeps the light, and the light keeps the Council. It fights from the fog.',
              [m1, m2, m3, m4, m5, m6])
