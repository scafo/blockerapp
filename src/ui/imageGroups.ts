// Gruppi delle foto, usati dal gioco (images.ts) e dalla build per i pacchi (vite.config.ts): niente import qui.

// foto della prima schermata (titolo e intro): all'avvio si scaricano solo queste, il resto arriva in sottofondo mentre si guarda
// il titolo (2 dicembre 2026: all'avvio 26 MB di foto, su un buon 4G 25 s prima di poter giocare)
// (7 dicembre 2026: tolte le foto dell'intro, che non parte più all'apertura: ~1,5 MB in meno prima della home)
export const FIRST = /^(home|cos)-|^room-.*-day$/;

/** Foto che i telefoni caricano solo quando servono (vedi LAZY_PHONE in images.ts). */
export const LAZY = /^(load|m|intro)-(?!nave$)/;
