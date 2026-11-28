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

## Chapter I, The Mountain (built)

The player's base is under the Alps. The Grey Throne comes up from Italy.

| # | Mission | Type | Theatre | Main objective | Bonus objectives |
|---|---|---|---|---|---|
| 1 | First Light | Conquest, guided | Switzerland | Hold 7 provinces | Within 4:00; never lose Bern |
| 2 | Hold the Pass | Defence | Switzerland and northern Italy | Hold the Gotthard for 5:00 | At most 3 units lost; destroy 6 |
| 3 | Black Gold | Raid | Vienna basin | Hold 3 oil wells for 45 s | Within 7:00; at most 2 units lost |
| 4 | The Brenner Line | Breakthrough | Tyrol and Trentino | Take Trento and Verona | Within 9:00; take 4 cities |

Simulation with a simple active player (`scripts/tmp/mission-sim.ts` in the shadow copy):

| Mission | Result | Time | Bonus objectives |
|---|---|---|---|
| 1 | Won | 36 s, without the guide | Both |
| 2 | Won | 5:00 | 1 of 2 |
| 3 | Won | 1:45 | 1 of 2 |
| 4 | Won with 3 seeds out of 4 | about 1:35 | 1 of 2 |
| 4 | Lost with 1 seed out of 4 | Eliminated at 3:37 | — |

A real player is slower, so the times need Nico's playtest.

## Next chapters (ideas, to build)

### II, The Oil Road (Danube and Carpathians, against the Grey Throne)
1. **Danube Crossing.** Conquest: take Budapest.
2. **The Puszta Pocket.** Encirclement: make N enemy units surrender in the Hungarian plain.
3. **Ploiești.** Raid on the biggest oil field in Europe.
4. **Carpathian Signal.** Fragment mission: reach a site of the Fall and hold it. A piece of the lore opens.
5. **The Throne's Fortress.** Siege: the capital of the Grey Throne, with Marshal Ostrov's portrait.

### III, The Rhine Houses (Rhine, Ruhr, Benelux, against the Aristocrazia)
Missions on factories and cities:
- defence of a bridge;
- a pocket in the Ardennes;
- a raid on the Ruhr factories;
- the siege of the Houses' city.

### IV, The Lantern Council (Caucasus and Baku, against the Cabal)
- Mountains and oil: the Grozny and Baku wells.
- Missions where the enemy appears out of the fog, because the Cabal works in the shadows.

### V, The Advent (all of Europe)
- The Signal stops counting.
- Final missions against everyone.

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
4. **Missions for chapters II–V,** with the encirclement, Fragment and siege types.
5. **Images for every mission.** For now they reuse existing photos (`front-2`, `front-3`, `intro-colonna`, `home-valle`).
