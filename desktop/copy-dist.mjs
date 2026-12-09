// Copia il gioco compilato (dist/) dentro l'app per PC prima di impacchettarla.
import { cpSync, rmSync } from 'node:fs';

rmSync('desktop/app/dist', { recursive: true, force: true });
cpSync('dist', 'desktop/app/dist', { recursive: true });
