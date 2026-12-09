# Archeon su Steam

Versione per PC (Nico, 9 dicembre 2026): Electron, Windows, Mac e Linux (Steam Deck). Gioco **a pagamento, senza acquisti dentro**:
Gemme e Commander's Crate nascoste come nell'app iOS (`src/platform.ts`). Si apre a schermo intero, F11 passa alla finestra.

## Costruire

```
npm run build:desktop
```

Le cartelle pronte finiscono in `desktop/release/`:
- `win-unpacked/` (Windows, si avvia `Archeon.exe`)
- `mac-universal/Archeon.app` (Mac Intel e Apple Silicon)
- `linux-unpacked/` (Linux e Steam Deck, si avvia `archeon`)

## Passi di Nico (account e pagamenti sono tuoi)

1. **Steamworks**: iscriviti come sviluppatore su partner.steamgames.com e paga Steam Direct (100 $ per gioco, tornano dopo 1.000 $ di vendite).
   Servono dati fiscali e bancari.
2. **Crea l'app**: ti dà l'**App ID**. Crea tre depot (Windows, macOS, Linux): ti danno i **Depot ID**.
3. **Metti i numeri** nei file di questa cartella: `APPID` in `app_build.vdf`, `DEPOT_WIN`, `DEPOT_MAC`, `DEPOT_LINUX` in `app_build.vdf` e
   nei tre `depot_*.vdf`.
4. **Avvio** (Steamworks, Installation, Launch Options):
   - Windows: `Archeon.exe`
   - macOS: `Archeon.app`
   - Linux: `archeon`
5. **Caricare**: scarica lo Steamworks SDK, poi con `steamcmd` (login col tuo account Steam, il codice di Steam Guard lo metti tu):
   ```
   steamcmd +login <tuo_utente> +run_app_build <percorso>/desktop/steam/app_build.vdf +quit
   ```
6. **Prezzo**: in Steamworks, Pricing. Il gioco è a pagamento (scelta di Nico).
7. **Pagina del negozio** (serve prima di "Coming soon"): capsule e screenshot, vedi sotto.
8. **Mac**: senza firma Apple "Developer ID" la versione Mac parte da Steam ma macOS può avvisare. Se vuoi firmarla e notarizzarla
   serve il certificato Developer ID Application dal tuo account Apple (passo tuo).

## Pagina del negozio: cosa serve (misure di Steam)

- Header capsule 920×430, small capsule 462×174, main capsule 1232×706, vertical capsule 748×896, page background 1438×810
- Library: capsule 600×900, hero 3840×1240, logo 1280×720 (trasparente), header 920×430
- Almeno 5 screenshot 1920×1080 del gioco vero
- Trailer (consigliato)
- Descrizione breve (max 300 caratteri) e lunga, generi e tag, requisiti di sistema
