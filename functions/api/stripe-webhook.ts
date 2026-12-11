// Cloudflare Pages Functions: /api/stripe-webhook usa lo stesso codice di api/stripe-webhook.ts (Vercel ha messo in pausa il sito l'11 dicembre 2026).
import { POST } from '../../api/stripe-webhook.js';

export const onRequestPost = (c: { request: Request }) => POST(c.request);
