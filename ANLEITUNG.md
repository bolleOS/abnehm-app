# Abnehm-App

Eigene Kalorien-, Makro-, Gewichts- und Bauchumfang-App. Kein Abo, keine Werbung, alle Daten bleiben auf dem Handy.

## Auf das Xiaomi 15 installieren (einmalig)

1. Die neueste `Abnehm-App.apk` holen: entweder aus diesem Ordner oder am Handy unter
   https://github.com/bolleOS/abnehm-app/releases/latest
2. Auf dem Handy die Datei antippen.
3. HyperOS fragt, ob die App (z. B. „Dateien“, „Chrome“ oder „Drive“) **unbekannte Apps installieren** darf → erlauben.
4. Bei der Xiaomi-Sicherheitsprüfung auf **Trotzdem installieren** tippen (die App ist nicht aus dem Play Store, deshalb die Warnung).
5. Die alte Version muss nicht gelöscht werden – einfach drüber installieren, deine Daten bleiben erhalten.

## Updates – wie bei Martha

Ab Version 2 holt sich die App neue Versionen selbst aus dem Internet. Eine neue APK brauchst du nur in seltenen Fällen.

- Die App schaut beim Öffnen nach, ob es etwas Neues gibt (höchstens alle 30 Minuten) und lädt es leise im Hintergrund.
- Eingespielt wird es beim nächsten Öffnen, wenn die App mindestens drei Minuten zu war. So startet nie etwas mitten im Eintragen neu.
- Danach öffnet sich einmal das Fenster **Das ist neu** mit allen Neuerungen. Unter **Profil → App → Was ist neu?** kannst du es wieder öffnen.
- **Profil → App → Nach Updates schauen** holt ein Update sofort und spielt es gleich ein.
- Essen, Gewicht, Fotos und Einstellungen bleiben bei einem Update unverändert.
- Stürzt ein Update beim Start ab, geht die App von selbst zur letzten funktionierenden Version zurück.
- Nur wenn sich der Android-Teil ändert (neues Plugin, neue Rechte, neues Symbol), erscheint auf „Heute“ **Großes Update → Installieren**. Die App lädt die neue APK selbst und öffnet den Android-Installer. Beim ersten Mal fragt Android, ob die Abnehm-App Apps installieren darf → erlauben, zurück, nochmal „Installieren“.

## Funktionen

- **Heute:** Kalorien-Ring, Makros, Wochenleiste, Mahlzeiten mit Empfehlung, „Wie gestern“, Wasser, Tipp des Tages
- **Lebensmittel:** Live-Barcode-Scanner, Suche in Open Food Facts (deutsche Produkte, mit Bild und Nutri-Score), ~70 Grundnahrungsmittel offline, eigene Lebensmittel, Rezepte, Favoriten, Zuletzt/Häufig, Schnelleintrag
- **Statistik:** 7/30 Tage, Durchschnitt, Defizit in kg Fett, Serie, Makro-Verteilung, 18 Erfolge
- **Adaptives Kalorienziel:** Nach ~2 Wochen (10 komplett eingetragene Tage, 5 Wiegungen, die erste Woche zählt nicht) misst die App deinen echten Verbrauch aus Essen und Gewichtstrend. Jede Woche kommt ein Check-in mit Vorschlag fürs Ziel (höchstens ±200 kcal pro Woche).
- **Plausibilitäts-Check:** Passen Kalorien und Makros eines Produkts nicht zusammen (z. B. kJ statt kcal, Werte pro Portion), warnt die App und schlägt eine Korrektur vor.
- **Wochen-Rückblick:** Jede Woche deine Woche als Story im Wrapped-Stil – Defizit in Gramm Fett, Wochen-Hit, Protein, Trend und dein Ess-Typ, zum Teilen als Bild.
- **Körper:** Gewicht mit 7-Tage-Durchschnitt und Prognose, Bauchumfang, BMI, Taille-zu-Größe, Fortschrittsfotos mit Vorher/Nachher
- **Intervallfasten** mit Timer, Phasen und Benachrichtigung
- **Erinnerungen:** Wiegen, Mahlzeiten, Wasser
- **Backup:** Profil → Daten → Backup erstellen (unbedingt ab und zu machen!)

## Update veröffentlichen (am Mac)

Doppelklick auf **`Update-veroeffentlichen.command`** im Projektordner, die Neuerungen eintippen (eine pro Zeile, leere Zeile = fertig) – fertig. Das Skript prüft den Code, baut das Update, lädt es auf GitHub hoch, und die App holt es sich beim nächsten Öffnen.

Oder im Terminal:

```bash
npm run release -- "Was ist neu 1" "Was ist neu 2"
```

Wenn Android-Teile geändert wurden (neues Plugin, neue Rechte), stattdessen:

```bash
npm run release -- --native "Was ist neu"
```

Optionen: `--minor`, `--major`, `--version=2.3.0`, `--dry` (nur bauen, nichts hochladen).

Zum Testen im Browser: `npm run dev`

## Wichtig: Signatur-Schlüssel sichern

Der Ordner `~/.abnehm-app` (im Benutzerordner am Mac) enthält den Schlüssel, mit dem die APK signiert wird.
Ohne genau diesen Schlüssel lassen sich spätere Versionen **nicht** über die installierte App drüber installieren.
Den Ordner also mit ins Backup nehmen (z. B. Time Machine oder USB-Stick). Er gehört **nicht** ins GitHub-Repo.
