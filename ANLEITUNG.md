# Abnehm-App

Eigene Kalorien-, Makro-, Gewichts- und Bauchumfang-App. Kein Abo, keine Werbung, alle Daten bleiben auf dem Handy.

## Auf das Xiaomi 15 installieren (einmalig)

1. Die neueste `Abnehm-App.apk` holen: entweder aus diesem Ordner oder am Handy unter
   https://github.com/bolleOS/abnehm-app/releases/latest
2. Auf dem Handy die Datei antippen.
3. HyperOS fragt, ob die App (z. B. „Dateien“, „Chrome“ oder „Drive“) **unbekannte Apps installieren** darf → erlauben.
4. Bei der Xiaomi-Sicherheitsprüfung auf **Trotzdem installieren** tippen (die App ist nicht aus dem Play Store, deshalb die Warnung).
5. Die alte Version muss nicht gelöscht werden – einfach drüber installieren, deine Daten bleiben erhalten.

## Updates

Ab Version 2 aktualisiert sich die App selbst:

- **Kleine Updates** (Design, Funktionen, Fehler) lädt die App beim Start leise im Hintergrund. Oben auf „Heute“ erscheint dann **„Neu starten“** – fertig.
- **Große Updates** (neue Android-Rechte, neue Plugins) zeigen **„Installieren“**. Die App lädt die neue APK selbst herunter und öffnet den Android-Installer. Beim ersten Mal fragt Android, ob die Abnehm-App Apps installieren darf → erlauben, zurück, nochmal „Installieren“.
- Manuell prüfen: **Profil → App → Prüfen**.

## Funktionen

- **Heute:** Kalorien-Ring, Makros, Wochenleiste, Mahlzeiten mit Empfehlung, „Wie gestern“, Wasser, Tipp des Tages
- **Lebensmittel:** Live-Barcode-Scanner, Suche in Open Food Facts (deutsche Produkte, mit Bild und Nutri-Score), ~70 Grundnahrungsmittel offline, eigene Lebensmittel, Rezepte, Favoriten, Zuletzt/Häufig, Schnelleintrag
- **Statistik:** 7/30 Tage, Durchschnitt, Defizit in kg Fett, Serie, Makro-Verteilung, 18 Erfolge
- **Körper:** Gewicht mit 7-Tage-Durchschnitt und Prognose, Bauchumfang, BMI, Taille-zu-Größe, Fortschrittsfotos mit Vorher/Nachher
- **Intervallfasten** mit Timer, Phasen und Benachrichtigung
- **Erinnerungen:** Wiegen, Mahlzeiten, Wasser
- **Backup:** Profil → Daten → Backup erstellen (unbedingt ab und zu machen!)

## Neue Version veröffentlichen (am Mac)

```bash
npm run release -- "Was ist neu 1" "Was ist neu 2"
```

Das baut alles, erhöht die Version, lädt das Update auf GitHub hoch – die App holt es sich beim nächsten Start.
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
