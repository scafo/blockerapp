// Cloudflare Pages Functions: /api/feedback usa lo stesso codice di api/feedback.ts (Vercel ha messo in pausa il sito l'11 dicembre 2026).
import { POST } from '../../api/feedback.js';

export const onRequestPost = (c: { request: Request }) => POST(c.request);
