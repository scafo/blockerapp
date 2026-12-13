# Piano di crescita (ricerca agenti, 13 dicembre 2026)

**1) Verdetto**

Siamo sotto l'obiettivo. Chi è tornato almeno un altro giorno va dal 10,5% al 15,5%, e il D7 vero è ancora più basso, quindi siamo lontani dal 20%. Il server giù l'11 e il 12 dicembre spiega solo il calo dell'ultimo gruppo: dall'8 al 10 dicembre il server funzionava e si restava comunque sul 13-15%. Ci sono due perdite, e vanno chiuse in quest'ordine:
- **Il primo match.** Il 30% di chi arriva alla home non apre mai la mappa, e più di metà di chi prende una provincia non arriva alla fine.
- **Il giorno dopo.** Il gioco non dà nessun motivo per tornare domani.

**2) Top 10 interventi, in ordine**

1. **Non far aspettare le foto prima del primo match**
   - Per il giocatore: preme Gioca e la mappa si apre in pochi secondi. Oggi il gioco scarica 11 MB di foto dei menu su telefono, 23 MB su computer, prima di aprire la mappa.
   - Perché: tra home e mappa perdiamo 813 persone a settimana. Il codice aspetta tutte le foto (TitleScene, images.ts, LoadScene).
   - Effort S. Metrica: home → mappa, dal 70% a circa l'80%.

2. **GIOCA SUBITO per chi è nuovo**
   - Per il giocatore: un solo pulsante grande. Parte una partita di 15 minuti, difficoltà minima, mappa del mondo, senza la schermata del Sandbox con 11 gruppi di opzioni. Il menu completo compare dopo la prima partita.
   - Perché: Territorial.io e OpenFront hanno un solo pulsante Play. Oggi finisce una partita solo il 53% di chi ne inizia una.
   - Effort S. Metrica: home → mappa, prime partite finite.

3. **Telefoni deboli: niente più schermo morto**
   - Per il giocatore: se WebGL si blocca, il gioco si ricarica da solo in modalità leggera invece di mostrare un errore. Su telefono si limita la risoluzione e la Modalità prestazioni si accende da sola.
   - Perché: Sentry segnala crash su Android deboli e i giocatori si lamentano del lag. Oggi screen.ts fa disegnare fino a 3 volte la risoluzione su telefoni economici.
   - Effort S. Metrica: errori in Sentry, mappa caricata su Android.

4. **Un obiettivo chiaro nel Sandbox, più una modalità Blitz da 5 minuti**
   - Per il giocatore: tre tappe (prendi 5 province, prendi una città, prendi una capitale) con una barra di avanzamento. Nella prima partita, tre suggerimenti: come mandare truppe, come costruire, come dividere le unità con X e C.
   - Perché: oggi il Sandbox non ha nessun obiettivo, quindi il dato "645 su 1.482" mischia due cose diverse. I giocatori chiedono come si dividono le unità.
   - Effort M. Metrica: prima provincia → obiettivo, dal 44% a oltre il 60%.

5. **Ultimatum prima della guerra e resa quando cade la capitale**
   - Per il giocatore: prima della dichiarazione di guerra ci sono 35 secondi di tensione, con tre scelte: cedere una provincia, pagare un tributo o rifiutare. Quando prendi la capitale, l'impero si arrende: lo annetti, lo tieni come alleato che paga, oppure chiedi un risarcimento.
   - Perché: sono le due richieste più frequenti nei feedback. Oggi in RunState la resa vale solo tra impero e impero, mai quando c'è di mezzo il giocatore. Hearts of Iron 4 ha già sia la fase di tensione sia la resa.
   - Effort S. Metrica: abbandoni a metà partita, partite finite.

6. **Schermata finale con il prossimo obiettivo e il Grado del Comandante**
   - Per il giocatore: una barra del grado che si riempie anche quando perdi. Si vede cosa sblocca il grado successivo, e c'è un solo pulsante grande scelto in base a com'è andata (rivincita, oppure un fronte più difficile). Oggi il pulsante principale è TORNA ALLA HOME.
   - Perché: il grado (merito) è già previsto in balance.ts ma è spento. Clash, Polytopia e Call of War mostrano tutti una barra di progresso dopo ogni partita.
   - Effort M. Metrica: partite per sessione, D1.

7. **Fronte del Giorno con classifica, più una serie di giorni con regalo in home**
   - Per il giocatore: ogni giorno la stessa mappa per tutti, con una classifica ("sei il numero 412 su 1.830"). Il regalo giornaliero si ritira dalla home e c'è un calendario di 7 giorni con regali sempre più grandi. Oggi il regalo è nascosto in Mercato, poi Negozio.
   - Perché: Wordle è cresciuto così. BootScene legge già ?seed=, quindi il gioco sa già ricreare la stessa mappa per tutti.
   - Effort M. Metrica: D1 e D7.

8. **Salvataggio automatico e pulsante CONTINUA**
   - Per il giocatore: se chiude la scheda o riceve una telefonata, la partita resta salvata. In home compare "Continua: 23 province, 12 minuti rimasti".
   - Perché: i giocatori lo chiedono. Il salvataggio di una partita esiste già in devResume.ts, ma solo negli strumenti di debug. Questo copre anche in buona parte la richiesta di una modalità infinita.
   - Effort M. Metrica: partite finite, D1 da telefono.

9. **Partita Rapida: una stanza pubblica che si riempie di IA**
   - Per il giocatore: Multigiocatore porta subito in una partita con il conto alla rovescia. I posti vuoti diventano imperi IA. A fine partita c'è "Aggiungi amico".
   - Perché: OpenFront e Territorial funzionano così. Oggi serve un codice stanza e le amicizie sono 0.
   - Effort L. Metrica: D7, amicizie, account.

10. **Chiedere l'account al momento giusto**
   - Per il giocatore: dopo la prima vittoria compare "Tieni il tuo grado su ogni dispositivo", con accesso via Google, Discord o codice email. Dentro Instagram compare una barra "Apri nel browser per non perdere i progressi".
   - Perché: oggi ha un account solo il 3% dei visitatori. Instagram porta 876 visitatori, ma nel suo browser interno l'accesso Google è bloccato e i progressi si perdono.
   - Effort S. Metrica: percentuale di account, ritorno dei visitatori da Instagram.

**3) Piano soldi**

Cosa attivare, in quest'ordine:
- **Misurare l'acquisto (S).** Eventi PostHog per vista negozio, inizio pagamento, pagamento riuscito. Oggi non sappiamo dove si fermano i compratori.
- **Commander Edition a 4,99 $, una tantum, al posto della Cassa (M).** Include senza pubblicità, modalità infinita, più slot di salvataggio, il badge visibile nelle stanze e tutti gli stili mappa. Non toglie niente di gratuito: è la logica di "paga come Polytopia". L'offerta compare nella schermata finale dalla terza partita, e si paga prima di creare l'account (Stripe chiede l'email, Apple Pay incluso).
- **Pubblicità limitata (M), con un test metà giocatori con e metà senza.** Video a premio solo se il giocatore lo sceglie ("raddoppia il regalo"). Al massimo una pubblicità tra una partita e l'altra, mai il primo giorno e mai durante la partita. Si spegne se il D1 scende di un punto.
- **CrazyGames (M).** Porta traffico e paga la sua parte della pubblicità senza lavoro nostro.
- **Steam a pagamento, 5,99-7,99 $.** Si apre la pagina subito per raccogliere wishlist, ma il lancio va fatto dopo aver sistemato lag e divisione delle unità.

Stima realistica con il traffico di oggi:
- Pubblicità: 90-180 $ al mese.
- Commander Edition: 50-125 $ al mese.
- Totale: circa 150-300 $ al mese.
- Steam: 800-4.000 $ una volta sola al lancio.

Sono stime basate su medie del settore, non misurate su Archeon. La leva vera è il traffico.

**4) Idee da scartare o rimandare**

- **Riattivare Gemme e acceleratori dei timer:** sembra spillare soldi, e la Base la usano in pochi.
- **Estetiche da vendere in multigiocatore:** con 3 clan e stanze vuote non le vede nessuno. Se ne parla dopo la Partita Rapida.
- **Stagioni classificate dei clan:** servono prima la Partita Rapida e il Fronte del Giorno.
- **Rendita del Centro Comando e rapporto del mattino:** girano attorno alla Base, che i dati del 7 dicembre dicono quasi inutilizzata.
- **Notifiche push e app installabile:** lavoro grande (L), e solo il 10-15% le accetterebbe. Prima ci vuole un motivo per tornare, poi il promemoria.
- **Mondo persistente infinito come modalità separata (L):** il salvataggio automatico copre quasi tutto il bisogno.
- **Modalità zombie "Outbreak":** rischia di rompere il tono militare anni '70. Le ribellioni partigiane si possono fare più avanti.
- **Vendere le altre 3 potenze:** buona idea in futuro, ma oggi sono solo IA e mancano i loro contenuti.
- **Banner pubblicitari su telefono:** rendono poco e rovinano lo schermo.
