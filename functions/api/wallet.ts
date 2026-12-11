// Cloudflare Pages Functions: /api/wallet usa lo stesso codice di api/wallet.ts (Vercel ha messo in pausa il sito l'11 dicembre 2026).
import { GET, POST } from '../../api/wallet.js';

export const onRequestGet = (c: { request: Request }) => GET(c.request);
export const onRequestPost = (c: { request: Request }) => POST(c.request);
