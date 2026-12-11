// Cloudflare Pages Functions: /api/checkout usa lo stesso codice di api/checkout.ts (Vercel ha messo in pausa il sito l'11 dicembre 2026).
import { POST } from '../../api/checkout.js';

export const onRequestPost = (c: { request: Request }) => POST(c.request);
