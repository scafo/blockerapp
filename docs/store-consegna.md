# Consegna agli store (14 dicembre 2026)

## App Store (iPhone)

Pronto nel progetto:
- solo iPhone (`TARGETED_DEVICE_FAMILY = 1`, tolte le rotazioni iPad), quindi niente screenshot iPad;
- versione 1.0, build 2;
- manifest della privacy con Product Interaction, Crash Data e Performance Data, non collegati alla persona e senza tracking;
- web build aggiornata (`npm run build && npx cap sync`).

Passi di Nico:
1. In Xcode, Settings → Accounts: entra con l'Apple ID dello sviluppatore (team K67M39ZTSC). Senza account l'archivio si ferma con "No Accounts". La firma automatica aggiunge Game Center all'App ID.
2. Archivia e carica: Xcode → Product → Archive → Distribute App → App Store Connect.
   In alternativa, dal terminale:
   `xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath ../build-ios/Archeon-1.0-2.xcarchive archive -allowProvisioningUpdates`
3. In App Store Connect → Game Center, crea:
   - la classifica `archeon.best_provinces`;
   - i trofei `archeon.first_victory` e `archeon.provinces_100`.
4. App Privacy: Data Not Linked to You.
   - Usage Data: Product Interaction.
   - Diagnostics: Crash Data e Performance Data.
   - Tracking: No.
5. Questionario sull'età: "Infrequent/Mild Cartoon or Fantasy Violence" e "Infrequent/Mild Realistic Violence".
6. Privacy Policy URL: https://archeonwar.com/privacy
7. Screenshot iPhone 6,9" (1320 × 2868 o 2868 × 1320).

### Review Notes (da incollare)

Archeon is a real-time strategy game. The whole game is bundled in the app and runs offline; no account or login is needed. Single player: Sandbox and Tutorial against AI empires. Online multiplayer is optional: one player creates a room and shares an 8-letter code with friends. There is no chat; players only see each other's commander names. Game Center records the best province count and two achievements. Local notifications only remind the player when an in-game timer finishes. There are no in-app purchases in this version.

## Google Play

Pronto nel progetto:
- versione 0.7.0 (versionCode 7; il workflow usa 100 + numero della corsa);
- target SDK 36;
- notifiche locali incluse: da Android 13 il gioco chiede il permesso.

Passi di Nico:
1. Crea la chiave di caricamento, una volta sola, e conservala: se la perdi non puoi più aggiornare l'app.
   `keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`
2. Su GitHub → Settings → Secrets → Actions aggiungi:
   - `ANDROID_KEYSTORE_BASE64`: il risultato di `base64 -i upload.jks`;
   - `ANDROID_KEYSTORE_PASSWORD`;
   - `ANDROID_KEY_ALIAS` (`upload`).
3. Avvia "android-release" in GitHub Actions e scarica l'AAB.
4. In Play Console:
   1. crea l'app "Archeon";
   2. compila Data safety: dati di interazione con l'app e diagnostica, raccolti e non condivisi, niente tracciamento;
   3. compila la classificazione dei contenuti (violenza lieve);
   4. carica l'AAB su Test chiuso.
5. Test chiuso: con un account personale nuovo servono almeno 12 tester iscritti per 14 giorni di fila prima della produzione. I tester entrano con il loro Gmail (lista email o Google Group). Poi Play dà il link `https://play.google.com/apps/testing/com.ashenatlas.game`.
