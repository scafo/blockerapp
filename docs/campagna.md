# Campaign in chapters

Decided with Nico on 28 November 2026.

## Choices

| Question | Nico's choice |
|---|---|
| Structure | Linear chapters, as in Call of Duty. Missions come in a fixed order. |
| Map | Europe first. Other theatres (America, then the world) come later. |
| Mission types | All of them: conquest, defence, manoeuvre, raid and Fragment. The first missions also teach the game. |
| Between missions | Counterattacks and the Signal. |

Before this, Nico said on 27 November: "you conquer only pieces of land at a time, there will be missions".

## How a mission works

**The theatre.** A mission is played on a piece of the Europe map called the theatre. The theatre is set by a list of countries and an optional lon/lat box.

**Land outside the theatre.**
- It stays on the map in grey.
- For the engine it is a wall (`src/map/theatre.ts`): ships, fords and units crossing the sea cannot go through it.
- Oil wells are counted on the whole of Europe, so they stay in the same places in every mission.

**Factions.**
- Each side has a start place, a number of starting provinces, units, troops and, for the enemy, bunkers.
- Bunkers go on the enemy provinces closest to the player, so they form the line in the way.
- Empires use the names of the campaign's rival powers (`powers` in `campaign.json`):
  - The Grey Throne (Imperium);
  - The Rhine Houses (Aristocrazia);
  - The Lantern Council (Cabal);
  - The Senate of Concord (Republica).
- Every enemy is at war with the player from the start. There is no diplomacy.

**Objectives.** Each mission has one main objective and two bonus objectives, so three in total. The best result is saved for each mission.

The main objective can be one of these:
- take these places;
- hold these places until the timer ends;
- hold N provinces;
- hold N oil wells while the tankers load;
- destroy N units;
- make N units surrender in a pocket.

The bonus objectives can be one of these:
- finish within a time limit;
- lose at most N units;
- destroy N units;
- take N cities;
- never lose your starting province.

**Rewards.** A mission gives a fixed reward on top of the loot from the field. The full reward comes the first time; a replay gives 30% (`BALANCE.mission.replayReward`).

**Seed.** Each mission has a fixed seed, so a replayed mission starts the same way, like a level.

**First mission.** It uses the guided run's rules and guide. Provinces cost what they cost on the world map: Europe provinces have twice as many cells.

**Where things live.**
- Text, places and numbers for each mission: `src/data/campaign.json`.
- Logic: `src/game/mission.ts`, `RunState.setupMission`, `missionTick`, `missionResult`.

## The campaign is also the tutorial

Nico, 28 November 2026: "use the campaign both to explain the game and to teach the units little by little".

Each mission teaches one thing about the game. When it introduces a new unit, the mission:
- lets you deploy that unit even before it is researched (`teach` in `campaign.json`);
- opens the unit's card at the start, with time stopped: the video recorded from the game, what the unit is, what it beats and what beats it;
- lists it in the Operations briefing as "New unit".

Tips appear one at a time, when they become useful (`hints`):
- at a given time;
- at the first contact with enemy units;
- at your first assault;
- when an enemy offensive is announced.

Enemy targets (cities to take) start fortified with a bunker.

## Chapter I, The Mountain (Alps, against the Grey Throne)

| # | Mission | Teaches | Goal |
|---|---|---|---|
| 1 | First Light | Deploy infantry from the capital, move it, take free land (guide arrows) | Hold 7 provinces |
| 2 | The Lake Militia | Assaults on enemy provinces; who beats whom (infantry vs scouts) | Take Lucerne |
| 3 | Hold the Pass | **Artillery**; front lines (G); strategic pause (Space) | Hold the Gotthard 5:00 |
| 4 | Black Gold | **Scouts**; resources, upkeep, ECONOMY | Hold 3 wells for 45 s |
| 5 | The Inn Valley | Factories (BUILD); regions (O); supply | Take Innsbruck |
| 6 | The Brenner Line | Breaking a bunker line with everything learned | Take Trento and Verona |

## Chapter II, The Oil Road (Danube, Hungary, Romania, against the Grey Throne)

| # | Mission | Teaches | Goal |
|---|---|---|---|
| 1 | Danube Crossing | **Armour**; terrain (MAP, Terrain) | Take Budapest |
| 2 | The Iron Plain | **Engineers** against armour | Hold Szeged 5:00 |
| 3 | The Puszta Pocket | Encirclement and supply | Take Debrecen; bonus objective: 2 units surrendering in a pocket |
| 4 | The Black Sea Coast | **Gunboat**; landings | Take Constanța |
| 5 | Ploiești | Every unit for what it beats | Hold 4 wells for 60 s |
| 6 | The Throne's Fortress | Final siege | Take Bucharest |

New photos (Z-Image Turbo, `concept-art/missions/gen.sh`): `m-lago`, `m-inn`, `m-ploiesti`, `m-bucarest`. The other missions reuse existing ones.

**Simulation** (`scripts/tmp/mission-sim.ts`, a simple player that deploys infantry, keeps a third at home and sends the rest at the target):
- Most missions are won in 1–5 minutes.
- The Puszta Pocket and The Throne's Fortress are won with 2 seeds out of 3.
- Nico's playtest is needed.

## Chapter III, The Rhine Houses (Rhine and Ruhr, against the Rhine Houses)

Written on 29 November 2026 (Nico: "Capitoli III–V").

| # | Mission | Teaches | Goal |
|---|---|---|---|
| 1 | The Saar Gap | The Houses field armour: engineers in front | Take Saarbrücken and Kaiserslautern |
| 2 | Crossing the Rhine | Rivers slow units; keep the bridgehead | Take Frankfurt |
| 3 | The Kassel Ring | Fast units around the flank | Take Kassel and Göttingen; bonus objective: 2 units surrendering |
| 4 | The Ruhr Furnaces | Build factories on what you take | Take Essen and Dortmund |
| 5 | The Arnhem Bridge | Defence against offensives | Hold Arnhem 5:00 |
| 6 | The Duchess's Court | Siege | Take Cologne and Düsseldorf |

## Chapter IV, The Lantern Council (Caucasus, against the Lantern Council)

| # | Mission | Teaches | Goal |
|---|---|---|---|
| 1 | The Kuban Landing | Gunboats soften the shore | Take Krasnodar |
| 2 | The Maykop Wells | Fast units take the wells | Hold 2 oil wells for 60 s |
| 3 | The Military Road | Mountains favour the defender | Hold Vladikavkaz 5:00 |
| 4 | Tbilisi | Scouts find gaps in the hills | Take Tbilisi |
| 5 | Grozny Burning | Hold every well at once | Hold 3 oil wells for 60 s |
| 6 | The City of Lanterns | Siege of a peninsula | Take Baku |

## Chapter V, The Advent (Europe, against all three)

| # | Mission | Kind | Goal |
|---|---|---|---|
| 1 | The Cold Marsh | Fragment | Hold the Fragment site in Polesia 6:00 (against the Throne) |
| 2 | Three Crowns | Conquest, two enemies | Take Warsaw |
| 3 | The White Lake Fragment | Fragment | Hold the lake shore in Karelia 6:00 (against the Council) |
| 4 | The Iron Ring | Pocket, two enemies | Take Prague and Brno |
| 5 | Under the Mountain | Fragment | Hold the Gotthard 7:00 (Throne and Houses) |
| 6 | The Advent | Siege, three enemies | Take Berlin, Frankfurt on the Oder and Stettin |

The Fragment missions are hold missions on a Fall site: there are no anomalies on the map. They reuse existing photos
(`front-*`, `m-*`). Levels: chapter III level 2, chapter IV 2 (Baku 3), chapter V 3. The simple simulator either wins
fast or is wiped out, as it already did on The Brenner Line and The Throne's Fortress: Nico's playtest decides the balance.

## Still to do

1. **Counterattacks.**
   - After some missions an empire attacks a piece already won.
   - A defence mission appears before the next one.
   - If you skip it, you lose that piece and its bonus, and the Signal goes up.
2. **The Signal.**
   - A campaign clock that goes up with every mission and goes down with the Fragment missions.
   - Thresholds make the enemies stronger and unlock lore.
   - It is never a game over.
3. **Pieces kept.**
   - Every theatre won stays yours on a Europe map in Operations.
   - It gives a bonus: for example fuel from Ploiești, factories from the Ruhr.
4. ~~Missions for chapters III–V~~ (done 29 November 2026).
