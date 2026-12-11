// Cloudflare Pages Functions: /api/diag usa lo stesso codice di api/diag.ts (Vercel ha messo in pausa il sito l'11 dicembre 2026).
import { POST } from '../../api/diag.js';

export const onRequestPost = (c: { request: Request }) => POST(c.request);
