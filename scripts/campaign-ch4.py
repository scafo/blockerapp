# Capitolo IV della campagna, The Lantern Council (Nico, 3 dicembre 2026: niente abilità aeree, tolte dalla partita il
# 27 novembre; il capitolo insegna nebbia e ricognitori, radar, montagne e logistica, le offensive annunciate, le sacche in
# grande). Battaglie da 25 a 55 reparti per parte nel Caucaso, contro il Consiglio delle Lanterne (cabal).
# Uso: python3 scripts/campaign-ch4.py
from campaign_lib import say, coach, note, cam, mark, unmark, arrow, unarrow, unlock, spawn, wake, beat, write_chapter

COUNCIL = 'cabal'
NOVOROSSIYSK, KRASNODAR, MAYKOP = [37.77, 44.72], [38.97, 45.04], [40.1, 44.61]
PYATIGORSK, NALCHIK, VLADIKAVKAZ = [43.06, 44.04], [43.62, 43.49], [44.68, 43.02]
TBILISI, GANJA, GORI = [44.79, 41.72], [46.36, 40.68], [44.11, 41.98]
MOZDOK, GROZNY, MAKHACHKALA = [44.65, 43.74], [45.69, 43.32], [47.5, 42.98]
SHEKI, SHAMAKHI, BAKU = [47.17, 41.2], [48.64, 40.63], [49.87, 40.41]
LOCK = ['extract']

# ---------- 1: la nebbia ----------
m1 = {
    'id': 'c4m1', 'title': 'Into the Fog', 'kind': 'conquista', 'place': 'Kuban', 'image': 'front-3',
    'briefing': [
        'RADAR: Lantern convoys leave Novorossiysk every night. Lights out, no flags.',
        'COMMAND: The Council does not stand in the open like the Throne. It hides, and it waits.',
        'COMMAND: You cannot fight what you cannot see. Learn to look first.',
    ],
    'area': {'countries': ['Russia'], 'box': [36.6, 43.9, 41.2, 46.4]},
    'you': {'at': NOVOROSSIYSK, 'land': 6, 'army': {'fanteria': 12, 'corazzati': 4, 'ricognitori': 5, 'artiglieria': 3}, 'troops': 640, 'loot': 450},
    'enemies': [{'kind': 'empire', 'at': KRASNODAR, 'land': 26, 'civ': COUNCIL, 'army': {'fanteria': 14, 'corazzati': 4, 'artiglieria': 3, 'ricognitori': 2}, 'bunkers': 4, 'troops': 460}],
    'level': 2, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [KRASNODAR], 'text': 'Take Krasnodar'},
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
        beat({'on': 'take', 'at': KRASNODAR}, unmark('kr')),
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
    'you': {'at': KRASNODAR, 'land': 10, 'army': {'fanteria': 14, 'corazzati': 5, 'ricognitori': 3, 'artiglieria': 4, 'genio': 2}, 'troops': 680, 'loot': 600},
    'enemies': [{'kind': 'empire', 'at': MAYKOP, 'land': 24, 'civ': COUNCIL, 'army': {'fanteria': 16, 'corazzati': 5, 'artiglieria': 3, 'ricognitori': 2}, 'bunkers': 3, 'troops': 480}],
    'level': 2, 'ai': {'graceMs': 0, 'offensiveFirstMs': 60000, 'offensiveEveryMs': 55000}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'wells', 'n': 4, 'holdMs': 60000, 'text': 'Hold 4 oil wells for 60 seconds'},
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
    ],
}

# ---------- 3: la strada militare ----------
m3 = {
    'id': 'c4m3', 'title': 'The Military Road', 'kind': 'sfondamento', 'place': 'Darial pass', 'image': 'front-6',
    'briefing': [
        'RADAR: One road through the mountains, Vladikavkaz to Tbilisi. Council columns on it, heading north.',
        'COMMAND: The highest mountains in Europe. Every valley is a fortress, every road is long.',
        'COMMAND: Nalchik, then Vladikavkaz: the door to the road.',
    ],
    'area': {'countries': ['Russia', 'Georgia'], 'box': [41.8, 41.8, 46.4, 44.6]},
    'you': {'at': PYATIGORSK, 'land': 5, 'army': {'fanteria': 16, 'artiglieria': 6, 'genio': 4, 'corazzati': 4, 'ricognitori': 3}, 'troops': 720, 'loot': 600},
    'enemies': [{'kind': 'empire', 'at': VLADIKAVKAZ, 'land': 26, 'civ': COUNCIL, 'army': {'fanteria': 18, 'artiglieria': 5, 'genio': 3, 'ricognitori': 2}, 'bunkers': 9, 'troops': 520}],
    'level': 2, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [NALCHIK], 'text': 'Take Nalchik'},
    'phases': [{'kind': 'take', 'at': [VLADIKAVKAZ], 'text': 'Take Vladikavkaz, the door to the road'}],
    'stars': [{'kind': 'time', 'ms': 900000, 'text': 'Finish within 15:00'}, {'kind': 'losses', 'n': 7, 'text': 'Lose at most 7 units'}],
    'reward': {'metallo': 560, 'benzina': 340, 'cibo': 480},
    'script': [
        beat({'on': 'start'}, cam(NALCHIK, 7), mark('nal', NALCHIK, 'Nalchik', 'enemy'),
             say('High mountains', 'Here everything you learned in the Alps counts double. Mountains defend almost twice as well and slow every '
                 'unit, armour most of all. Supply roads are long: put a SUPPLY DEPOT behind every valley you take, a HOSPITAL '
                 'where the army rests, and let engineers and artillery open the bunkers.', pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('nal'), cam(VLADIKAVKAZ, 7), mark('vla', VLADIKAVKAZ, 'Vladikavkaz', 'enemy'),
             say('The door', 'Nalchik is ours. Vladikavkaz guards the road south: the Council has dug in on every slope around it.', pose='warn')),
        beat({'on': 'take', 'at': VLADIKAVKAZ}, unmark('vla')),
    ],
}

# ---------- 4: le offensive ----------
m4 = {
    'id': 'c4m4', 'title': 'Tbilisi', 'kind': 'difesa', 'place': 'Georgia', 'image': 'front-2',
    'briefing': [
        'INTERCEPT: ...the lamps in Tbilisi are not to go out. The people must see the light holds.',
        'COMMAND: We are through the mountains and Tbilisi is ours. The Council wants it back, all of it at once.',
        'COMMAND: Their attacks come in waves, announced. Use the warning.',
    ],
    'area': {'countries': ['Georgia', 'Armenia', 'Azerbaijan'], 'box': [42.2, 40.0, 47.4, 42.8]},
    'you': {'at': TBILISI, 'land': 14, 'army': {'fanteria': 18, 'corazzati': 6, 'artiglieria': 6, 'genio': 4, 'ricognitori': 3}, 'troops': 760, 'loot': 600},
    'enemies': [{'kind': 'empire', 'at': GANJA, 'land': 28, 'civ': COUNCIL, 'army': {'fanteria': 22, 'corazzati': 8, 'artiglieria': 5, 'ricognitori': 3}, 'troops': 560}],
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
        beat({'on': 'phase', 'n': 1}, cam(GANJA, 7), mark('gan', GANJA, 'Ganja', 'enemy'),
             say('Their turn to wait', 'Three waves broke on Tbilisi. Their army is spent: go east and take Ganja before the next one forms.',
                 pose='proud')),
        beat({'on': 'take', 'at': GANJA}, unmark('gan')),
    ],
}

# ---------- 5: le sacche in grande ----------
m5 = {
    'id': 'c4m5', 'title': 'Grozny Burning', 'kind': 'sacca', 'place': 'Chechnya', 'image': 'm-ploiesti',
    'briefing': [
        "RADAR: Grozny's derricks are lit. The Council is pumping everything to Baku before we arrive.",
        'COMMAND: Their northern army sits around Grozny with the sea at its back. One road out: the coast road to Makhachkala.',
        'COMMAND: Take the coast road and nothing in Grozny goes home.',
    ],
    'area': {'countries': ['Russia'], 'box': [43.4, 42.2, 48.4, 44.8]},
    'you': {'at': MOZDOK, 'land': 12, 'army': {'fanteria': 18, 'corazzati': 8, 'ricognitori': 4, 'artiglieria': 6, 'genio': 3}, 'troops': 800, 'loot': 650},
    'enemies': [{'kind': 'empire', 'at': GROZNY, 'land': 30, 'civ': COUNCIL, 'army': {'fanteria': 24, 'corazzati': 6, 'artiglieria': 6, 'genio': 3}, 'bunkers': 6, 'troops': 580}],
    'level': 3, 'ai': {'graceMs': 0}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [MAKHACHKALA], 'text': 'Cut the coast road: take Makhachkala'},
    'phases': [{'kind': 'take', 'at': [GROZNY], 'text': 'Take Grozny'}],
    'stars': [{'kind': 'pocket', 'n': 4, 'text': 'Make 4 units surrender in a pocket'}, {'kind': 'losses', 'n': 8, 'text': 'Lose at most 8 units'}],
    'reward': {'metallo': 600, 'benzina': 500, 'cibo': 540},
    'script': [
        beat({'on': 'start'}, cam([46.4, 43.2], 6), mark('mak', MAKHACHKALA, 'Makhachkala', 'enemy'), arrow('a', MOZDOK, MAKHACHKALA),
             say('The long hook', 'Do not hit Grozny head on. Leave infantry on a line in front of it and send the armour on a long hook east '
                 'to the coast. When Makhachkala falls, everything around Grozny is cut off.', pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('mak'), unarrow('a'), cam(GROZNY, 7), mark('gro', GROZNY, 'Grozny', 'enemy'),
             say('Closed', 'The coast road is ours. Grozny is in the bag: squeeze it from every side and let hunger do half the work.', pose='proud')),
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
    'you': {'at': SHEKI, 'land': 10, 'army': {'fanteria': 26, 'corazzati': 10, 'artiglieria': 8, 'genio': 5, 'ricognitori': 5}, 'troops': 1000, 'loot': 700},
    'enemies': [{'kind': 'empire', 'at': BAKU, 'land': 30, 'civ': COUNCIL, 'army': {'fanteria': 30, 'corazzati': 8, 'artiglieria': 8, 'genio': 5, 'ricognitori': 3}, 'bunkers': 14, 'troops': 800}],
    'level': 3, 'ai': {'graceMs': 0, 'offensiveFirstMs': 120000, 'offensiveEveryMs': 90000}, 'timeMs': 0, 'lock': LOCK,
    'goal': {'kind': 'take', 'at': [SHAMAKHI], 'text': 'Take Shamakhi'},
    'phases': [{'kind': 'take', 'at': [BAKU], 'text': 'Take Baku'}],
    'stars': [{'kind': 'time', 'ms': 1200000, 'text': 'Finish within 20:00'}, {'kind': 'cities', 'n': 5, 'text': 'Take 5 cities'}],
    'reward': {'metallo': 800, 'benzina': 700, 'cibo': 700},
    'script': [
        beat({'on': 'start'}, cam(SHAMAKHI, 7), mark('sha', SHAMAKHI, 'Shamakhi', 'enemy'),
             say('The last lantern', 'The biggest army you have commanded against the most bunkers you have seen. Scouts and radar to see, '
                 'depots and rails to move, artillery and engineers for the forts, armour for the hook. And they will counterattack.',
                 pose='brief'), id='s'),
        beat({'on': 'phase', 'n': 1}, unmark('sha'), cam(BAKU, 7), mark('bak', BAKU, 'Baku', 'enemy'),
             say('The city', 'Shamakhi is ours. Baku is on a peninsula: close the neck and the city has nowhere to go.', pose='warn')),
        beat({'on': 'take', 'at': BAKU}, unmark('bak')),
    ],
}

write_chapter(3, 'Baku burns day and night. The Council keeps the light, and the light keeps the Council. It fights from the fog.',
              [m1, m2, m3, m4, m5, m6])
