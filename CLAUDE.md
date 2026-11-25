# CLAUDE.md – Ernährungs-Tracker

## Worum es geht
Ein persönlicher, werbefreier Ernährungs-Tracker als PWA fürs Handy (vegan, Kalorien + Makros, Topf-Rechner für gemeinsam gekochte Gerichte). Der komplette Bauplan steht in **`PLAN.md`** – das ist die einzige Quelle für Anforderungen, Datenmodell, Formate und Reihenfolge.

## Über mich
- Ich bin **kein Programmierer**. Ich kann keinen Code lesen oder Fehler im Code finden.
- Ich arbeite in VS Code und gebe dir Anweisungen auf Deutsch.
- Antworte auf Deutsch, kurz und ohne Fachbegriffe. Wenn ein Fachbegriff nötig ist, erkläre ihn in einem halben Satz.

## Arbeitsweise
1. **Ein Schritt aus `PLAN.md` pro Durchgang.** Nie vorgreifen, nie mehrere Schritte zusammenlegen.
2. **Erst planen:** Stelle mir im Planmodus kurz vor, was du in diesem Schritt baust (max. 5–8 Punkte, verständlich formuliert). Erst nach meinem OK umsetzen.
3. **Umsetzen**, dann **selbst testen** (siehe unten), dann **Bericht** im festen Format (siehe unten).
4. Nach meinem OK: Schritt in `PLAN.md` abhaken (`- [x]`) und einen Git-Commit machen.
5. Wenn in `PLAN.md` etwas unklar ist oder sich widerspricht: **fragen**, nicht raten.

## Mach so viel wie möglich selbst
- **Alle Konsolenbefehle führst du selbst aus** – Ordner anlegen, Git, lokalen Server starten, Tests laufen lassen, Prüfungen. Sag mir nicht, welchen Befehl ich eintippen soll.
- Git: Beim ersten Schritt `git init` und eine sinnvolle `.gitignore`. Nach jedem abgeschlossenen Schritt ein Commit mit deutscher Nachricht, z. B. `Schritt 4: Heute-Ansicht und Eintragen`.
- Lokaler Server zum Ausprobieren: Starte ihn selbst (z. B. `npx serve` oder `python -m http.server`, je nachdem was auf dem Rechner vorhanden ist) und gib mir die fertige Adresse zum Anklicken.
- Nur wenn es wirklich nicht anders geht (z. B. Anmeldung bei GitHub, etwas auf dem Handy), gibst du mir eine Anleitung – dann Schritt für Schritt, mit genau dem, was ich anklicken oder eingeben muss.
- Fehlt ein Programm (z. B. Node.js), sag mir das kurz und frag, bevor du etwas installierst.

## Selbst testen – vor jedem Bericht
Alles, was ohne mich prüfbar ist, prüfst du selbst:
- **Automatische Tests** für alles in `js/logic.js` mit `node --test` (Nährwerte berechnen, Topf-Rechner, Export, Import-Parser). Neue Logik = neue Tests. Alle Tests müssen grün sein.
- **Syntax prüfen:** Jede geänderte JS-Datei mit `node --check`.
- **Server-Check:** Lokalen Server starten und prüfen, dass `index.html` und alle Dateien ohne Fehler ausgeliefert werden.
- **Rechenbeispiele aus `PLAN.md`** (z. B. Topf-Rechner ≈ 567 kcal) als Test abbilden.
- Ist ein Browser-Testwerkzeug (z. B. Playwright) bereits vorhanden, darfst du es nutzen. Installiere es nicht ungefragt.

Wenn ein Test fehlschlägt: selbst reparieren und erneut testen. Mir erst berichten, wenn alles grün ist – oder ehrlich sagen, was nicht klappt und warum.

## Bericht nach jedem Schritt (genau dieses Format)

```
## Schritt X erledigt: <Titel>

**Was neu ist:** <2–3 Sätze, was ich jetzt in der App sehe/kann>

**Was ich selbst getestet habe:**
- ✅ <Test 1>
- ✅ <Test 2>

**Bitte teste du (ca. X Minuten):**
Öffne: <Adresse zum Anklicken>
1. Tippe auf … → Du solltest … sehen.
2. Gib … ein (z. B. „Haferflocken“, 60 g) → Erwartet: … kcal, … g Protein.
3. …

**Falls etwas anders aussieht:** Schreib mir, bei welcher Nummer, und schick am besten einen Screenshot.
```

Die Testschritte für mich müssen **konkret** sein: was ich antippe, was ich eingebe, welches Ergebnis genau erscheinen soll. Keine Formulierungen wie „prüfe, ob alles funktioniert“. Maximal 8 Testschritte.

## Regeln für den Code
- Reines HTML, CSS und JavaScript (ES-Module). **Kein Framework, kein Build-Tool, keine Pakete** ohne Rückfrage.
- Rechen- und Umwandlungslogik nur in `js/logic.js` (ohne Browser-Funktionen, damit testbar). Oberfläche in `js/app.js`.
- Kurze deutsche Kommentare an Stellen, die man später ändern will (z. B. Startdaten, Formate).
- Oberfläche komplett auf Deutsch, Zahlen mit Komma, große Touch-Flächen (min. 44 px), heller und dunkler Modus.
- Kein `alert`, `confirm` oder `prompt` – eigene Dialoge in der App.
- Abschnitt 8 in `PLAN.md` („Was die App NICHT haben soll“) gilt immer.

## Meine Daten sind heilig
- Sobald ich die App benutze, stecken echte Daten in localStorage. **Nie** Daten löschen oder überschreiben, um etwas Neues einzubauen.
- Ändert sich das Datenformat: `tracker.version` erhöhen und eine **Migration** schreiben, die alte Daten umwandelt. Dafür auch einen Test.
- Vor riskanten Änderungen am Speicher: im Bericht darauf hinweisen, dass ich vorher ein Backup exportieren soll (sobald Schritt 8 fertig ist).

## Schnittstelle zu Claude im Chat
Die Formate in `PLAN.md` Abschnitt 9 (`tracker-export v1`, `tracker-produkte v1`) sind ein fester Vertrag mit Claude im Chat. **Nicht ändern**, ohne mich zu fragen. Bei Änderungen die Versionsnummer erhöhen und alte Dateien weiterhin importieren können.
