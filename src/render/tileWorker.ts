// Thread a parte che prepara i riquadri della carta (tileRaster): il gioco non si ferma mentre si zooma.
import { buildTileBuf, type TileCtx } from './tileRaster';

let ctx: TileCtx | null = null;

self.onmessage = (e: MessageEvent) => {
  const m = e.data as { t: 'init'; ctx: TileCtx } | { t: 'job'; id: number; d: number; tx: number; ty: number; relief: boolean; gen: number };
  if (m.t === 'init') { ctx = m.ctx; return; }
  if (!ctx) return;
  const { buf, w, h } = buildTileBuf(ctx, m.d, m.tx, m.ty, m.relief);
  (self as unknown as Worker).postMessage({ id: m.id, gen: m.gen, buf, w, h }, [buf.buffer]);
};
