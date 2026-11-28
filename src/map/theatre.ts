// Teatro della missione (Nico, 28 novembre 2026: "conquisti solo dei pezzi di terra alla volta"): la terra fuori dal settore
// resta disegnata ma per il motore non c'è (casella null, come il mare). WALL la distingue dal mare vero: navi, guadi e
// traversate delle pedine non ci passano. Vale per la carta in uso, la mette generateMap.
let WALL: Uint8Array | null = null;

export const setWall = (w: Uint8Array | null) => { WALL = w; };

/** Casella di terra fuori dal teatro della missione. */
export const isWall = (i: number) => WALL !== null && i >= 0 && WALL[i] === 1;
