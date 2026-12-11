// Cloudflare Pages Functions: /api/spend usa lo stesso codice di api/spend.ts (Vercel ha messo in pausa il sito l'11 dicembre 2026).
import { POST } from '../../api/spend.js';

export const onRequestPost = (c: { request: Request }) => POST(c.request);
