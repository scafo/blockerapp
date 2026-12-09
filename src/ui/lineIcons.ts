// Icone a linea (Lucide, licenza ISC, pacchetto lucide-static): per l'interfaccia, dove quelle generate con l'AI non reggono
// (Nico, 23 novembre 2026: "le icone rifatte o prese da qualche parte"). Diventano texture `li-<nome>` bianche, da tingere.
import Phaser from 'phaser';
import hammer from 'lucide-static/icons/hammer.svg?raw';
import flask from 'lucide-static/icons/flask-conical.svg?raw';
import truck from 'lucide-static/icons/truck.svg?raw';
import hourglass from 'lucide-static/icons/hourglass.svg?raw';
import user from 'lucide-static/icons/user-round.svg?raw';
// icona delle Gemme: cristalli come quelli del negozio, disegnati qui nello stile Lucide (Nico, 1 dicembre 2026: "il logo della
// gemma non rispecchia la gemma"; prima le scintille di Lucide)
import sparkles from './icons/crystals.svg?raw';
import back from 'lucide-static/icons/arrow-left.svg?raw';
import volume from 'lucide-static/icons/volume-2.svg?raw';
import mute from 'lucide-static/icons/volume-x.svg?raw';
import wheat from 'lucide-static/icons/wheat.svg?raw';
import cog from 'lucide-static/icons/cog.svg?raw';
import fuel from 'lucide-static/icons/fuel.svg?raw';
import map from 'lucide-static/icons/map.svg?raw';
import spline from 'lucide-static/icons/spline.svg?raw';
import arrow from 'lucide-static/icons/arrow-big-right.svg?raw';
import crosshair from 'lucide-static/icons/crosshair.svg?raw';
import pointer from 'lucide-static/icons/mouse-pointer-2.svg?raw';
import plus from 'lucide-static/icons/plus.svg?raw';
import pencil from 'lucide-static/icons/pencil.svg?raw';
import landPlot from 'lucide-static/icons/land-plot.svg?raw';
import close from 'lucide-static/icons/x.svg?raw';
import stop from 'lucide-static/icons/octagon-x.svg?raw';
import radar from 'lucide-static/icons/radar.svg?raw';
import flag from 'lucide-static/icons/flag.svg?raw';
import mountain from 'lucide-static/icons/mountain.svg?raw';
import chart from 'lucide-static/icons/chart-column.svg?raw';
import clock from 'lucide-static/icons/clock.svg?raw';
import settings from 'lucide-static/icons/settings.svg?raw';
import coins from 'lucide-static/icons/coins.svg?raw';
import waypoints from 'lucide-static/icons/waypoints.svg?raw';
import exit from 'lucide-static/icons/log-out.svg?raw';
import list from 'lucide-static/icons/list.svg?raw';
import frontLine from 'lucide-static/icons/arrows-up-from-line.svg?raw';
import chevronUp from 'lucide-static/icons/chevron-up.svg?raw';
import chevronDown from 'lucide-static/icons/chevron-down.svg?raw';
import chevronLeft from 'lucide-static/icons/chevron-left.svg?raw';
import chevronRight from 'lucide-static/icons/chevron-right.svg?raw';
import unlink from 'lucide-static/icons/unlink.svg?raw';
import swords from 'lucide-static/icons/swords.svg?raw';
import play from 'lucide-static/icons/play.svg?raw';
// costruzioni (Nico, 4 dicembre 2026: "migliorare le icone di factory, città, radar"): a linea, come il resto dei comandi
import anvil from 'lucide-static/icons/anvil.svg?raw'; // metallo nella barra in alto (Nico: l'ingranaggio e i lingotti non si capivano)
import wcitta from 'lucide-static/icons/building-2.svg?raw';
import wfabbrica from 'lucide-static/icons/factory.svg?raw';
import wradar from 'lucide-static/icons/satellite-dish.svg?raw';
import wrifornimenti from 'lucide-static/icons/warehouse.svg?raw';
// home (Nico, 9 dicembre 2026): tasto Social nella barra in alto e icone dei due social in basso; TikTok non è in Lucide, disegnato qui
import users from 'lucide-static/icons/users.svg?raw';
import instagram from 'lucide-static/icons/instagram.svg?raw';
import tiktok from './icons/tiktok.svg?raw';

const SVG: Record<string, string> = { hammer, flask, truck, hourglass, user, sparkles, back, volume, mute, wheat, cog, fuel, map, spline, arrow, crosshair, pointer, plus, pencil, landPlot, close, stop, radar, flag, mountain, chart, clock, settings, coins, waypoints, exit, list, frontLine, chevronUp, chevronDown, chevronLeft, chevronRight, unlink, swords, play, anvil, wcitta, wfabbrica, wradar, wrifornimenti, users, instagram, tiktok };
export type LineIcon = keyof typeof SVG;

const dataUrl = (src: string, size: number) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(src.replace('currentColor', '#ffffff').replace('width="24"', `width="${size}"`).replace('height="24"', `height="${size}"`))}`;

/** Nel preload della prima scena: tutte le icone a linea, nitide fino a 96 pixel veri. */
export function preloadLineIcons(scene: Phaser.Scene) {
  for (const [k, src] of Object.entries(SVG)) if (!scene.textures.exists(`li-${k}`)) scene.load.image(`li-${k}`, dataUrl(src, 96));
}

/** Carica le icone che mancano (lato `size` pixel veri); risolve quando sono pronte. */
export function loadLineIcons(scene: Phaser.Scene, size: number): Promise<void> {
  const todo = Object.entries(SVG).filter(([k]) => !scene.textures.exists(`li-${k}`));
  return Promise.all(todo.map(([k, src]) => new Promise<void>((done) => {
    const img = new Image(size, size);
    img.onload = () => { if (!scene.textures.exists(`li-${k}`)) scene.textures.addImage(`li-${k}`, img); done(); };
    img.onerror = () => done();
    img.src = dataUrl(src, size);
  }))).then(() => undefined);
}

/** Icona a linea centrata in (x, y), lato `size` punti. */
export function lineIcon(scene: Phaser.Scene, name: LineIcon, x: number, y: number, size: number, color = 0xffffff) {
  return scene.add.image(x, y, `li-${name}`).setDisplaySize(size, size).setTint(color);
}
