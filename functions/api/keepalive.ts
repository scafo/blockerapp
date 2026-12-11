// Cloudflare Pages Functions: /api/keepalive usa lo stesso codice di api/keepalive.ts (Vercel ha messo in pausa il sito l'11 dicembre 2026).
import { GET } from '../../api/keepalive.js';

export const onRequestGet = (c: { request: Request }) => GET(c.request);
