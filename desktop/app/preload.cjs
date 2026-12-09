// Dice al gioco che gira nella versione per PC (src/platform.ts: niente acquisti col sito, indirizzi del server interi).
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('archeonDesktop', { platform: process.platform });
