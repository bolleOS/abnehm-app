# Abnehm-App

Eigene Kalorien-, Makro-, Gewichts- und Bauchumfang-App. Kein Abo, keine Werbung, alle Daten bleiben auf dem Handy.

## Auf das Xiaomi 15 installieren

1. `Abnehm-App.apk` aus diesem Ordner aufs Handy bringen (USB-Kabel, Google Drive, Mail an dich selbst oder Telegram/WhatsApp an dich selbst).
2. Auf dem Handy die Datei antippen.
3. HyperOS fragt, ob die App (z. B. „Dateien“ oder „Drive“) **unbekannte Apps installieren** darf → erlauben.
4. Bei der Xiaomi-Sicherheitsprüfung auf **Trotzdem installieren** tippen (die App ist nicht aus dem Play Store, deshalb die Warnung).
5. Für den Barcode-Scanner lädt Android beim ersten Scan einmalig ein Google-Modul nach. Falls eine Meldung kommt, kurz warten und nochmal scannen.

## Funktionen

- **Tagebuch:** Frühstück, Mittag, Abend, Snacks mit Kalorien-Ring und Protein/Kohlenhydrate/Fett
- **Lebensmittel:** Suche in Open Food Facts (deutsche Produkte), Barcode-Scanner, ~70 Grundnahrungsmittel offline, eigene Lebensmittel, Rezepte, Favoriten, „Zuletzt“, Schnelleintrag
- **Körper:** Gewicht mit 7-Tage-Durchschnitt, Bauchumfang, BMI, Taille-zu-Größe-Verhältnis, Fortschritt zum Ziel
- **Wasser-Tracker**
- **Backup:** Einstellungen → Backup erstellen (unbedingt ab und zu machen!)

## Neue Version bauen (am Mac)

```bash
npm run apk
```

Danach liegt die neue `Abnehm-App.apk` wieder in diesem Ordner. Beim Installieren über die alte Version bleiben deine Daten erhalten.

Zum Testen im Browser: `npm run dev`
